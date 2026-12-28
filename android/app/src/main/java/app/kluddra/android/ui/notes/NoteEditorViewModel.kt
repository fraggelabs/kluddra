package app.kluddra.android.ui.notes

import androidx.compose.runtime.Immutable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import app.kluddra.android.data.local.NoteListItem
import app.kluddra.android.data.repo.NoteRepository
import app.kluddra.android.data.util.UuidV7
import app.kluddra.android.ui.theme.NoteColor
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Immutable
data class NoteEditorUiState(
    val noteId: String = "",
    val isNewNote: Boolean = true,
    val title: String = "",
    val hasManualTitle: Boolean = false,
    val blocks: List<NoteBlock> = listOf(NoteBlock("b0", NoteBlockType.PARAGRAPH, "")),
    val focusedBlockIndex: Int = 0,
    val focusRequestCounter: Int = 0,
    val pendingCursorOffset: Int? = null,
    val colorKey: String = NoteColor.LAVENDER.key,
    val isPinned: Boolean = false,
    val isReadOnly: Boolean = false,
    val isConflictCopy: Boolean = false,
    val createdAt: Long = 0L,
    val updatedAt: Long = 0L,
    val isLoaded: Boolean = false
) {
    val serializedBody: String
        get() = NoteFormatting.serializeBlocks(blocks)

    val effectiveTitleForSave: String
        get() = if (hasManualTitle && title.isNotBlank()) {
            title.trim()
        } else {
            NoteFormatting.autoGenerateTitleFromBlocks(blocks)
        }
}

class NoteEditorViewModel(
    private val noteRepository: NoteRepository,
    private val applicationScope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
) : ViewModel() {

    private val _uiState = MutableStateFlow(NoteEditorUiState())
    val uiState: StateFlow<NoteEditorUiState> = _uiState.asStateFlow()

    private var autoSaveJob: Job? = null
    private var observeJob: Job? = null
    private var nextBlockUid = 1
    private var localEditGeneration = 0L
    private var lastSavedGeneration = 0L

    private fun newUid(): String = "blk_${nextBlockUid++}"

    fun openNote(
        noteId: String?,
        initialTitle: String = "",
        initialBody: String = "",
        seedNote: NoteListItem? = null
    ) {
        autoSaveJob?.cancel()
        observeJob?.cancel()
        localEditGeneration = 0L
        lastSavedGeneration = 0L

        if (noteId.isNullOrBlank()) {
            val freshId = UuidV7.generate()
            val parsedBlocks = NoteFormatting.parseEditorBlocks(initialBody)
            nextBlockUid = parsedBlocks.size + 1
            val now = System.currentTimeMillis()
            _uiState.value = NoteEditorUiState(
                noteId = freshId,
                isNewNote = true,
                title = initialTitle,
                hasManualTitle = initialTitle.isNotBlank(),
                blocks = parsedBlocks,
                focusedBlockIndex = 0,
                focusRequestCounter = 1,
                colorKey = NoteColor.LAVENDER.key,
                isPinned = false,
                isReadOnly = false,
                isConflictCopy = false,
                createdAt = now,
                updatedAt = now,
                isLoaded = true
            )
            // Assign smart color avoiding immediate neighboring notes in the overview
            viewModelScope.launch {
                val smartColor = noteRepository.pickSmartNewNoteColor()
                _uiState.update { current ->
                    if (current.noteId == freshId) current.copy(colorKey = smartColor) else current
                }
                if (initialTitle.isNotBlank() || initialBody.isNotBlank()) {
                    flushSaveNow()
                }
            }
            return
        }

        // Seed immediately from the already-loaded overview NoteListItem so frame 0 of the
        // open-note transition already renders the exact background color, title, dates, and
        // (for notes <= 1024 chars) the full content — eliminating blank flashes and mid-transition
        // layout stalls.
        val seededFromFullBody = seedNote != null && !seedNote.hasMoreBody
        if (seedNote != null) {
            val seedBlocks = NoteFormatting.parseEditorBlocks(seedNote.bodyPreview)
            nextBlockUid = seedBlocks.size + 1
            val seedDerived = NoteFormatting.autoGenerateTitle(seedNote.bodyPreview)
            val seedManual = seedNote.title.isNotBlank() && seedNote.title != seedDerived
            _uiState.value = NoteEditorUiState(
                noteId = noteId,
                isNewNote = false,
                title = seedNote.title,
                hasManualTitle = seedManual,
                blocks = seedBlocks,
                colorKey = NoteColor.resolveForNote(seedNote.color, seedNote.id).key,
                isPinned = seedNote.isPinned,
                isReadOnly = seedNote.isReadOnly,
                isConflictCopy = seedNote.conflictOfNoteId != null,
                createdAt = seedNote.createdAt,
                updatedAt = seedNote.updatedAt,
                isLoaded = seededFromFullBody
            )
        } else {
            _uiState.value = NoteEditorUiState(noteId = noteId, isNewNote = false, isLoaded = false)
        }

        observeJob = viewModelScope.launch {
            noteRepository.observeNote(noteId).collect { entity ->
                if (entity == null) return@collect
                val snapshot = _uiState.value
                val hasPendingLocalEdits = localEditGeneration > lastSavedGeneration
                val needsInitialLoad = !snapshot.isLoaded
                val shouldRefreshContent = !needsInitialLoad && (
                    entity.isReadOnly && (entity.title != snapshot.title || entity.body != snapshot.serializedBody) ||
                        (!entity.isDirty && !hasPendingLocalEdits &&
                            (entity.title != snapshot.title || entity.body != snapshot.serializedBody))
                    )
                val parsed = if (needsInitialLoad || shouldRefreshContent) {
                    withContext(Dispatchers.Default) {
                        val blocks = NoteFormatting.parseEditorBlocks(entity.body)
                        val derived = NoteFormatting.autoGenerateTitle(entity.body)
                        blocks to derived
                    }
                } else {
                    null
                }
                _uiState.update { current ->
                    if (!current.isLoaded && parsed != null) {
                        val (parsedBlocks, derived) = parsed
                        nextBlockUid = parsedBlocks.size + 1
                        val manual = entity.title.isNotBlank() && entity.title != derived
                        current.copy(
                            title = entity.title,
                            hasManualTitle = manual,
                            blocks = parsedBlocks,
                            colorKey = NoteColor.resolveForNote(entity.color, entity.id).key,
                            isPinned = entity.isPinned,
                            isReadOnly = entity.isReadOnly,
                            isConflictCopy = entity.conflictOfNoteId != null,
                            createdAt = entity.createdAt,
                            updatedAt = entity.updatedAt,
                            isLoaded = true
                        )
                    } else {
                        val nextBlocks = if (shouldRefreshContent && parsed != null) {
                            parsed.first.map { it.copy(uid = newUid()) }
                        } else {
                            current.blocks
                        }
                        val nextDerived = if (shouldRefreshContent && parsed != null) parsed.second else ""
                        current.copy(
                            colorKey = NoteColor.resolveForNote(entity.color, entity.id).key,
                            isPinned = entity.isPinned,
                            isReadOnly = entity.isReadOnly,
                            isConflictCopy = entity.conflictOfNoteId != null,
                            createdAt = entity.createdAt,
                            updatedAt = entity.updatedAt,
                            title = if (shouldRefreshContent) entity.title else current.title,
                            hasManualTitle = if (shouldRefreshContent) {
                                entity.title.isNotBlank() && entity.title != nextDerived
                            } else {
                                current.hasManualTitle
                            },
                            blocks = nextBlocks
                        )
                    }
                }
            }
        }
    }

    fun onTitleChange(newTitle: String) {
        val state = _uiState.value
        if (state.isReadOnly) return
        _uiState.update {
            it.copy(
                title = newTitle,
                hasManualTitle = newTitle.isNotBlank()
            )
        }
        scheduleAutoSave()
    }

    fun onBlockFocused(index: Int) {
        _uiState.update { it.copy(focusedBlockIndex = index.coerceIn(0, (it.blocks.lastIndex).coerceAtLeast(0))) }
    }

    fun onBlockTextChange(index: Int, newText: String) {
        val state = _uiState.value
        if (state.isReadOnly || index !in state.blocks.indices) return
        val current = state.blocks[index]

        // Keep plain multi-line paragraphs inside ONE BasicTextField so Android's native
        // "Select all", cross-line drag-selection, and Backspace work seamlessly across the note.
        if (current.type == NoteBlockType.PARAGRAPH) {
            if (newText.contains('\n')) {
                val lines = newText.split('\n')
                if (lines.any { NoteFormatting.isListPrefixLine(it) }) {
                    val parsed = NoteFormatting.parseEditorBlocks(newText).map { it.copy(uid = newUid()) }
                    val mutable = state.blocks.toMutableList()
                    mutable.removeAt(index)
                    mutable.addAll(index, parsed)
                    val merged = NoteFormatting.mergeAdjacentParagraphs(mutable)
                    val newFocus = (index + parsed.lastIndex).coerceIn(0, merged.lastIndex)
                    _uiState.update {
                        it.copy(
                            blocks = merged,
                            focusedBlockIndex = newFocus,
                            focusRequestCounter = it.focusRequestCounter + 1,
                            pendingCursorOffset = merged[newFocus].text.length
                        )
                    }
                    scheduleAutoSave()
                    return
                }
            }
            val mutable = state.blocks.toMutableList()
            mutable[index] = current.copy(text = newText)
            _uiState.update { it.copy(blocks = mutable, focusedBlockIndex = index, pendingCursorOffset = null) }
            scheduleAutoSave()
            return
        }

        // List blocks (CHECKBOX / NUMBERED): Enter splits into next list item or exits empty list item.
        if (newText.contains('\n')) {
            val parts = newText.split('\n')
            val mutable = state.blocks.toMutableList()

            if (parts.size == 2 && parts[0].isEmpty() && parts[1].isEmpty()) {
                mutable[index] = current.copy(type = NoteBlockType.PARAGRAPH, isChecked = false, text = "")
                val (merged, targetIdx, cursorPos) = mergeAroundIndex(mutable, index, 0)
                _uiState.update {
                    it.copy(
                        blocks = merged,
                        focusedBlockIndex = targetIdx,
                        focusRequestCounter = it.focusRequestCounter + 1,
                        pendingCursorOffset = cursorPos
                    )
                }
                scheduleAutoSave()
                return
            }

            mutable[index] = current.copy(text = parts.first())
            var insertIdx = index + 1
            for (i in 1 until parts.size) {
                mutable.add(insertIdx, NoteBlock(uid = newUid(), type = current.type, text = parts[i], isChecked = false))
                insertIdx++
            }
            val newFocus = (insertIdx - 1).coerceIn(0, mutable.lastIndex)
            _uiState.update {
                it.copy(
                    blocks = mutable,
                    focusedBlockIndex = newFocus,
                    focusRequestCounter = it.focusRequestCounter + 1,
                    pendingCursorOffset = 0
                )
            }
            scheduleAutoSave()
            return
        }

        val mutable = state.blocks.toMutableList()
        mutable[index] = current.copy(text = newText)
        _uiState.update { it.copy(blocks = mutable, focusedBlockIndex = index, pendingCursorOffset = null) }
        scheduleAutoSave()
    }

    /**
     * Handles Backspace pressed when cursor is at position 0 of ANY block (empty OR non-empty):
     * - On a CHECKBOX / NUMBERED block: removes list prefix -> converts to plain PARAGRAPH (preserving text).
     * - On a PARAGRAPH block (index > 0): merges its text onto the end of the previous block seamlessly.
     */
    fun onBlockBackspaceAtStart(index: Int) {
        val state = _uiState.value
        if (state.isReadOnly || index !in state.blocks.indices) return
        val current = state.blocks[index]
        val mutable = state.blocks.toMutableList()

        if (current.type != NoteBlockType.PARAGRAPH) {
            mutable[index] = current.copy(type = NoteBlockType.PARAGRAPH, isChecked = false)
            val (merged, targetIdx, cursorPos) = mergeAroundIndex(mutable, index, 0)
            _uiState.update {
                it.copy(
                    blocks = merged,
                    focusedBlockIndex = targetIdx,
                    focusRequestCounter = it.focusRequestCounter + 1,
                    pendingCursorOffset = cursorPos
                )
            }
            scheduleAutoSave()
            return
        }

        if (index > 0) {
            val prev = mutable[index - 1]
            val joinOffset = prev.text.length
            val mergedText = if (prev.type == NoteBlockType.PARAGRAPH) {
                prev.text + current.text
            } else {
                // Joining a multi-line paragraph onto a list item keeps first line on the list item
                // and leaves any remaining lines in the paragraph below.
                val nl = current.text.indexOf('\n')
                if (nl >= 0) {
                    val firstPart = current.text.substring(0, nl)
                    val rest = current.text.substring(nl + 1)
                    mutable[index - 1] = prev.copy(text = prev.text + firstPart)
                    mutable[index] = current.copy(text = rest)
                    _uiState.update {
                        it.copy(
                            blocks = mutable,
                            focusedBlockIndex = index - 1,
                            focusRequestCounter = it.focusRequestCounter + 1,
                            pendingCursorOffset = joinOffset
                        )
                    }
                    scheduleAutoSave()
                    return
                } else {
                    prev.text + current.text
                }
            }
            mutable[index - 1] = prev.copy(text = mergedText)
            mutable.removeAt(index)
            _uiState.update {
                it.copy(
                    blocks = mutable,
                    focusedBlockIndex = index - 1,
                    focusRequestCounter = it.focusRequestCounter + 1,
                    pendingCursorOffset = joinOffset
                )
            }
            scheduleAutoSave()
        }
    }

    fun toggleBlockCheckbox(index: Int) {
        val state = _uiState.value
        if (state.isReadOnly || index !in state.blocks.indices) return
        val target = state.blocks[index]
        if (target.type != NoteBlockType.CHECKBOX) return
        val mutable = state.blocks.toMutableList()
        mutable[index] = target.copy(isChecked = !target.isChecked)
        _uiState.update { it.copy(blocks = mutable) }
        scheduleAutoSave()
    }

    fun toggleListTypeOnFocusedBlock(targetType: NoteBlockType, cursorOffset: Int = -1) {
        val state = _uiState.value
        if (state.isReadOnly || state.blocks.isEmpty()) return
        val idx = state.focusedBlockIndex.coerceIn(0, state.blocks.lastIndex)
        val current = state.blocks[idx]
        val nextType = if (current.type == targetType) NoteBlockType.PARAGRAPH else targetType
        val mutable = state.blocks.toMutableList()

        // Splitting a single line out of a multi-line PARAGRAPH into a CHECKBOX / NUMBERED block
        if (current.type == NoteBlockType.PARAGRAPH && nextType != NoteBlockType.PARAGRAPH && current.text.contains('\n')) {
            val safeCursor = (if (cursorOffset < 0) current.text.length else cursorOffset).coerceIn(0, current.text.length)
            val lineStart = current.text.lastIndexOf('\n', (safeCursor - 1).coerceAtLeast(0)).let { if (it < 0) 0 else it + 1 }
            val lineEnd = current.text.indexOf('\n', safeCursor).let { if (it < 0) current.text.length else it }
            val before = if (lineStart > 0) current.text.substring(0, lineStart - 1) else null
            val lineText = current.text.substring(lineStart, lineEnd)
            val after = if (lineEnd < current.text.length) current.text.substring(lineEnd + 1) else null
            val cursorInLine = (safeCursor - lineStart).coerceIn(0, lineText.length)

            mutable.removeAt(idx)
            var insertAt = idx
            if (before != null) {
                mutable.add(insertAt++, NoteBlock(uid = newUid(), type = NoteBlockType.PARAGRAPH, text = before))
            }
            val listIdx = insertAt
            mutable.add(insertAt++, NoteBlock(uid = newUid(), type = nextType, text = lineText, isChecked = false))
            if (after != null) {
                mutable.add(insertAt, NoteBlock(uid = newUid(), type = NoteBlockType.PARAGRAPH, text = after))
            }
            _uiState.update {
                it.copy(
                    blocks = mutable,
                    focusedBlockIndex = listIdx,
                    focusRequestCounter = it.focusRequestCounter + 1,
                    pendingCursorOffset = cursorInLine
                )
            }
            scheduleAutoSave()
            return
        }

        mutable[idx] = current.copy(
            type = nextType,
            isChecked = if (nextType == NoteBlockType.CHECKBOX) current.isChecked else false
        )
        val (finalBlocks, targetIdx, cursorPos) = if (nextType == NoteBlockType.PARAGRAPH) {
            mergeAroundIndex(mutable, idx, (if (cursorOffset < 0) current.text.length else cursorOffset).coerceIn(0, current.text.length))
        } else {
            Triple(mutable.toList(), idx, (if (cursorOffset < 0) current.text.length else cursorOffset).coerceIn(0, current.text.length))
        }
        _uiState.update {
            it.copy(
                blocks = finalBlocks,
                focusedBlockIndex = targetIdx,
                focusRequestCounter = it.focusRequestCounter + 1,
                pendingCursorOffset = cursorPos
            )
        }
        scheduleAutoSave()
    }

    private fun mergeAroundIndex(
        mutable: MutableList<NoteBlock>,
        index: Int,
        cursorInIndex: Int
    ): Triple<List<NoteBlock>, Int, Int> {
        var targetIdx = index
        var cursorPos = cursorInIndex
        // Merge with previous PARAGRAPH if present
        if (targetIdx > 0 && mutable[targetIdx].type == NoteBlockType.PARAGRAPH && mutable[targetIdx - 1].type == NoteBlockType.PARAGRAPH) {
            val prev = mutable[targetIdx - 1]
            val cur = mutable[targetIdx]
            cursorPos = prev.text.length + 1 + cursorPos
            mutable[targetIdx - 1] = prev.copy(text = "${prev.text}\n${cur.text}")
            mutable.removeAt(targetIdx)
            targetIdx -= 1
        }
        // Merge with next PARAGRAPH if present
        if (targetIdx < mutable.lastIndex && mutable[targetIdx].type == NoteBlockType.PARAGRAPH && mutable[targetIdx + 1].type == NoteBlockType.PARAGRAPH) {
            val cur = mutable[targetIdx]
            val next = mutable[targetIdx + 1]
            mutable[targetIdx] = cur.copy(text = "${cur.text}\n${next.text}")
            mutable.removeAt(targetIdx + 1)
        }
        return Triple(mutable.toList(), targetIdx, cursorPos)
    }

    private fun hasUnsavedContentEdits(state: NoteEditorUiState): Boolean {
        if (state.noteId.isBlank()) return false
        val hasContent = state.title.isNotBlank() || state.serializedBody.isNotBlank()
        if (!hasContent) return false
        return localEditGeneration > lastSavedGeneration ||
            (state.isNewNote && lastSavedGeneration == 0L)
    }

    fun setColor(color: NoteColor) {
        val state = _uiState.value
        if (state.noteId.isBlank()) return
        _uiState.update { it.copy(colorKey = color.key) }
        val needsSave = hasUnsavedContentEdits(state)
        val targetGen = localEditGeneration
        viewModelScope.launch {
            if (needsSave) {
                noteRepository.saveNote(
                    id = state.noteId,
                    title = state.effectiveTitleForSave,
                    body = state.serializedBody,
                    color = color.key,
                    isPinned = state.isPinned
                )
                if (targetGen > lastSavedGeneration) lastSavedGeneration = targetGen
                _uiState.update { if (it.noteId == state.noteId) it.copy(isNewNote = false) else it }
            }
            noteRepository.setColor(state.noteId, color.key)
        }
    }

    fun togglePin() {
        val state = _uiState.value
        if (state.noteId.isBlank()) return
        val nextPinned = !state.isPinned
        _uiState.update { it.copy(isPinned = nextPinned) }
        val needsSave = hasUnsavedContentEdits(state)
        val targetGen = localEditGeneration
        viewModelScope.launch {
            if (needsSave) {
                noteRepository.saveNote(
                    id = state.noteId,
                    title = state.effectiveTitleForSave,
                    body = state.serializedBody,
                    color = state.colorKey,
                    isPinned = nextPinned
                )
                if (targetGen > lastSavedGeneration) lastSavedGeneration = targetGen
                _uiState.update { if (it.noteId == state.noteId) it.copy(isNewNote = false) else it }
            }
            noteRepository.setPinned(state.noteId, nextPinned)
        }
    }

    fun toggleReadOnly() {
        val state = _uiState.value
        if (state.noteId.isBlank()) return
        val nextLocked = !state.isReadOnly
        if (nextLocked) {
            autoSaveJob?.cancel()
        }
        val needsSave = nextLocked && hasUnsavedContentEdits(state)
        val targetGen = localEditGeneration
        viewModelScope.launch {
            if (needsSave) {
                noteRepository.saveNote(
                    id = state.noteId,
                    title = state.effectiveTitleForSave,
                    body = state.serializedBody,
                    color = state.colorKey,
                    isPinned = state.isPinned
                )
                if (targetGen > lastSavedGeneration) lastSavedGeneration = targetGen
                _uiState.update { if (it.noteId == state.noteId) it.copy(isNewNote = false) else it }
            }
            _uiState.update { it.copy(isReadOnly = nextLocked) }
            noteRepository.setReadOnly(state.noteId, nextLocked)
        }
    }

    fun moveToTrash(): String? {
        autoSaveJob?.cancel()
        val id = _uiState.value.noteId
        if (id.isBlank()) return null
        viewModelScope.launch { noteRepository.moveToTrash(id) }
        return id
    }

    fun flushSaveNow() {
        autoSaveJob?.cancel()
        val state = _uiState.value
        if (state.noteId.isBlank() || state.isReadOnly) return
        if (!hasUnsavedContentEdits(state)) return
        val body = state.serializedBody
        val finalTitle = state.effectiveTitleForSave
        val targetGen = localEditGeneration
        // Use applicationScope instead of viewModelScope so onCleared() never cancels an
        // in-flight final save when the user navigates away or the Activity is destroyed.
        applicationScope.launch {
            noteRepository.saveNote(
                id = state.noteId,
                title = finalTitle,
                body = body,
                color = state.colorKey,
                isPinned = state.isPinned
            )
            if (targetGen > lastSavedGeneration) {
                lastSavedGeneration = targetGen
            }
            _uiState.update { if (it.noteId == state.noteId) it.copy(isNewNote = false) else it }
        }
    }

    fun shareText(): String {
        val state = _uiState.value
        return NoteFormatting.toSharePlainText(state.effectiveTitleForSave, state.serializedBody)
    }

    private fun scheduleAutoSave() {
        localEditGeneration++
        val targetGen = localEditGeneration
        autoSaveJob?.cancel()
        autoSaveJob = viewModelScope.launch {
            delay(450L)
            val state = _uiState.value
            val body = state.serializedBody
            if (!state.isReadOnly && (state.title.isNotBlank() || body.isNotBlank())) {
                val saved = noteRepository.saveNote(
                    id = state.noteId,
                    title = state.effectiveTitleForSave,
                    body = body,
                    color = state.colorKey,
                    isPinned = state.isPinned
                )
                if (targetGen > lastSavedGeneration) {
                    lastSavedGeneration = targetGen
                }
                if (saved != null) {
                    _uiState.update { current ->
                        if (current.noteId == saved.id) {
                            current.copy(
                                isNewNote = false,
                                createdAt = saved.createdAt,
                                updatedAt = saved.updatedAt
                            )
                        } else {
                            current
                        }
                    }
                }
            }
        }
    }

    override fun onCleared() {
        flushSaveNow()
        super.onCleared()
    }

    companion object {
        fun factory(
            noteRepository: NoteRepository,
            applicationScope: CoroutineScope
        ): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T =
                    NoteEditorViewModel(noteRepository, applicationScope) as T
            }
    }
}
