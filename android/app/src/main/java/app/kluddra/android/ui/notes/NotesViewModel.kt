package app.kluddra.android.ui.notes

import androidx.compose.runtime.Immutable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import app.kluddra.android.data.local.NoteListItem
import app.kluddra.android.data.prefs.KluddraPreferences
import app.kluddra.android.data.prefs.NotesLayoutMode
import app.kluddra.android.data.prefs.NotesSortOrder
import app.kluddra.android.data.repo.NoteRepository
import app.kluddra.android.sync.SyncEngine
import app.kluddra.android.sync.SyncStatus
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

@Immutable
data class NoteCardUiModel(
    val note: NoteListItem,
    val preview: NotePreviewResult,
    val autoTitle: String
)

@Immutable
data class TrashUiState(
    val notes: List<NoteListItem> = emptyList()
)

@Immutable
data class NotesOverviewUiState(
    val query: String = "",
    val pinnedNotes: List<NoteCardUiModel> = emptyList(),
    val otherNotes: List<NoteCardUiModel> = emptyList(),
    val layoutMode: NotesLayoutMode = NotesLayoutMode.GRID,
    val sortOrder: NotesSortOrder = NotesSortOrder.UPDATED_DESC,
    val syncStatus: SyncStatus = SyncStatus(),
    val pendingCount: Int = 0,
    val isRefreshing: Boolean = false
)

@OptIn(ExperimentalCoroutinesApi::class, FlowPreview::class)
class NotesViewModel(
    private val noteRepository: NoteRepository,
    private val preferences: KluddraPreferences,
    private val syncEngine: SyncEngine,
    pendingCountFlow: kotlinx.coroutines.flow.Flow<Int>
) : ViewModel() {

    private data class SortAnchor(
        val noteId: String,
        val updatedAt: Long,
        val sortTitle: String
    )

    private val searchQuery = MutableStateFlow("")
    private val isRefreshing = MutableStateFlow(false)
    private val activeEditingNoteId = MutableStateFlow<String?>(null)
    @Volatile
    private var currentSortAnchor: SortAnchor? = null

    /**
     * Anchors the currently open note in its original list position while editing in dual-pane
     * tablet mode so auto-saves don't jump the card to #1 mid-typing; clearing or switching notes
     * immediately promotes the edited note to its new sorted position.
     */
    fun setActiveEditingNote(noteId: String?) {
        if (activeEditingNoteId.value != noteId) {
            if (noteId == null) {
                currentSortAnchor = null
            }
            activeEditingNoteId.value = noteId
        }
    }

    private val sortOrderFlow = preferences.settingsFlow
        .map { it.notesSortOrder }
        .distinctUntilChanged()

    private val layoutModeFlow = preferences.settingsFlow
        .map { it.notesLayoutMode }
        .distinctUntilChanged()

    // Partition, sort, AND pre-parse card previews off the main thread (Dispatchers.Default)
    // and debounce non-empty FTS queries so rapid typing, scrolling at 120 Hz, and background
    // sync ticks never stall UI frames or run Markdown regexes during composition.
    private val partitionedNotes = combine(
        searchQuery
            .debounce { q -> if (q.isBlank()) 0L else 120L }
            .distinctUntilChanged()
            .flatMapLatest { q ->
                if (q.isBlank()) noteRepository.observeActiveNotes()
                else noteRepository.searchActiveNotes(q)
            }
            .distinctUntilChanged(),
        sortOrderFlow,
        activeEditingNoteId
    ) { notes, sortOrder, editingId ->
        val cards = notes.map { note ->
            val rawPreview = NoteFormatting.parsePreview(note.bodyPreview, MAX_CARD_PREVIEW_BLOCKS)
            val preview = if (note.hasMoreBody && !rawPreview.hasMoreBlocks) {
                rawPreview.copy(hasMoreBlocks = true)
            } else {
                rawPreview
            }
            val autoTitle = if (note.title.isBlank()) {
                NoteFormatting.autoGenerateTitle(note.bodyPreview)
            } else {
                ""
            }
            NoteCardUiModel(
                note = note,
                preview = preview,
                autoTitle = autoTitle
            )
        }
        val anchor = when {
            editingId == null -> {
                currentSortAnchor = null
                null
            }
            currentSortAnchor?.noteId == editingId -> currentSortAnchor
            else -> {
                val target = cards.firstOrNull { it.note.id == editingId }
                val fresh = target?.let { card ->
                    SortAnchor(
                        noteId = card.note.id,
                        updatedAt = card.note.updatedAt,
                        sortTitle = card.note.title.ifBlank { card.autoTitle }.lowercase()
                    )
                }
                currentSortAnchor = fresh
                fresh
            }
        }
        val (pinned, others) = cards.partition { it.note.isPinned }
        sortNotes(pinned, sortOrder, anchor) to sortNotes(others, sortOrder, anchor)
    }.flowOn(Dispatchers.Default)

    val uiState: StateFlow<NotesOverviewUiState> = combine(
        searchQuery,
        partitionedNotes,
        layoutModeFlow,
        sortOrderFlow,
        syncEngine.observedStatus,
        pendingCountFlow.distinctUntilChanged(),
        isRefreshing
    ) { values ->
        val q = values[0] as String
        @Suppress("UNCHECKED_CAST")
        val partitioned = values[1] as Pair<List<NoteCardUiModel>, List<NoteCardUiModel>>
        val pinned = partitioned.first
        val others = partitioned.second
        val layout = values[2] as NotesLayoutMode
        val sort = values[3] as NotesSortOrder
        val sync = values[4] as SyncStatus
        val pending = values[5] as Int
        val refreshing = values[6] as Boolean

        NotesOverviewUiState(
            query = q,
            pinnedNotes = pinned,
            otherNotes = others,
            layoutMode = layout,
            sortOrder = sort,
            syncStatus = sync,
            pendingCount = pending,
            isRefreshing = refreshing
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = NotesOverviewUiState()
    )

    private fun sortNotes(
        notes: List<NoteCardUiModel>,
        order: NotesSortOrder,
        anchor: SortAnchor?
    ): List<NoteCardUiModel> {
        if (notes.size <= 1) return notes
        return when (order) {
            NotesSortOrder.UPDATED_DESC -> notes.sortedByDescending { card ->
                if (anchor != null && card.note.id == anchor.noteId) anchor.updatedAt else card.note.updatedAt
            }
            NotesSortOrder.CREATED_DESC -> notes.sortedByDescending { it.note.createdAt }
            NotesSortOrder.CREATED_ASC -> notes.sortedBy { it.note.createdAt }
            NotesSortOrder.TITLE_ASC -> notes.sortedBy { card ->
                if (anchor != null && card.note.id == anchor.noteId) {
                    anchor.sortTitle
                } else {
                    card.note.title.ifBlank { card.autoTitle }.lowercase()
                }
            }
        }
    }

    fun setSortOrder(order: NotesSortOrder) {
        viewModelScope.launch {
            preferences.setNotesSortOrder(order)
        }
    }

    val trashedNotes: StateFlow<TrashUiState> = noteRepository.observeTrashedNotes()
        .map { TrashUiState(it) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), TrashUiState())

    fun onQueryChange(newQuery: String) {
        searchQuery.value = newQuery
    }

    fun toggleLayoutMode() {
        viewModelScope.launch {
            val next = if (uiState.value.layoutMode == NotesLayoutMode.GRID) {
                NotesLayoutMode.LIST
            } else {
                NotesLayoutMode.GRID
            }
            preferences.setNotesLayoutMode(next)
        }
    }

    fun togglePin(note: NoteListItem) {
        viewModelScope.launch {
            noteRepository.setPinned(note.id, !note.isPinned)
        }
    }

    fun toggleReadOnly(note: NoteListItem) {
        viewModelScope.launch {
            noteRepository.setReadOnly(note.id, !note.isReadOnly)
        }
    }

    fun moveToTrash(noteId: String) {
        viewModelScope.launch {
            noteRepository.moveToTrash(noteId)
        }
    }

    fun restoreFromTrash(noteId: String) {
        viewModelScope.launch {
            noteRepository.restoreFromTrash(noteId)
        }
    }

    fun purgeNote(noteId: String) {
        viewModelScope.launch {
            noteRepository.purgeNote(noteId)
        }
    }

    fun emptyTrash() {
        viewModelScope.launch {
            noteRepository.emptyTrash(trashedNotes.value.notes)
        }
    }

    fun refreshSync() {
        viewModelScope.launch {
            isRefreshing.value = true
            try {
                syncEngine.syncNow()
            } finally {
                isRefreshing.value = false
            }
        }
    }

    companion object {
        private const val MAX_CARD_PREVIEW_BLOCKS = 12

        fun factory(
            noteRepository: NoteRepository,
            preferences: KluddraPreferences,
            syncEngine: SyncEngine,
            pendingCountFlow: kotlinx.coroutines.flow.Flow<Int>
        ): ViewModelProvider.Factory = object : ViewModelProvider.Factory {
            @Suppress("UNCHECKED_CAST")
            override fun <T : ViewModel> create(modelClass: Class<T>): T =
                NotesViewModel(noteRepository, preferences, syncEngine, pendingCountFlow) as T
        }
    }
}
