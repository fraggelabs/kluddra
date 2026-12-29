package app.kluddra.android.ui.notes

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.text.format.DateFormat
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsBottomHeight
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.outlined.CheckBox
import androidx.compose.material.icons.outlined.CheckBoxOutlineBlank
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.FormatBold
import androidx.compose.material.icons.outlined.FormatListNumbered
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.KeyboardHide
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.LockOpen
import androidx.compose.material.icons.outlined.PushPin
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.PushPin
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconToggleButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.key
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshots.SnapshotStateMap
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import app.kluddra.android.R
import app.kluddra.android.ui.components.kluddraCardShadow
import app.kluddra.android.ui.components.kluddraRaisedBorder
import app.kluddra.android.ui.theme.LocalKluddraDarkTheme
import app.kluddra.android.ui.theme.LocalKluddraSemantics
import app.kluddra.android.ui.theme.NoteColor
import kotlinx.coroutines.delay
import java.util.Locale

private class EditorHitTestBounds {
    var rootOffset: Offset = Offset.Zero
    var colorPickerBounds: Rect? = null
    var paletteButtonBounds: Rect? = null
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalMaterial3ExpressiveApi::class, ExperimentalLayoutApi::class)
@Composable
fun NoteEditorScreen(
    state: NoteEditorUiState,
    showBackButton: Boolean,
    onTitleChange: (String) -> Unit,
    onBlockFocused: (Int) -> Unit,
    onBlockTextChange: (Int, String) -> Unit,
    onBlockBackspaceAtStart: (Int) -> Unit,
    onToggleBlockCheckbox: (Int) -> Unit,
    onToggleListType: (NoteBlockType, Int) -> Unit,
    onSelectColor: (NoteColor) -> Unit,
    onTogglePin: () -> Unit,
    onToggleReadOnly: () -> Unit,
    onDelete: () -> Unit,
    onFlushSave: () -> Unit,
    onBack: () -> Unit,
    shareTextProvider: () -> String,
    modifier: Modifier = Modifier,
    collapseTopBarOnScroll: Boolean = false
) {
    val context = LocalContext.current
    val haptic = LocalHapticFeedback.current
    val focusManager = LocalFocusManager.current
    val keyboardController = LocalSoftwareKeyboardController.current
    val scrollState = rememberScrollState()
    val shareTitle = stringResource(R.string.share_chooser_title)
    val copiedToastText = stringResource(R.string.note_copied_toast)
    val darkTheme = LocalKluddraDarkTheme.current
    val semantics = LocalKluddraSemantics.current
    val noteColor = NoteColor.fromKey(state.colorKey)
    val todayTimeTemplate = stringResource(R.string.date_today_time)
    val yesterdayLabel = stringResource(R.string.date_yesterday)
    val is24Hour = remember(context) { DateFormat.is24HourFormat(context) }
    val zoneId = remember { java.time.ZoneId.systemDefault() }
    val locale = remember(todayTimeTemplate) { Locale.getDefault() }
    val today = remember(state.noteId, state.updatedAt, zoneId) { java.time.LocalDate.now(zoneId) }
    val hasDistinctEdit = NoteDateFormatter.hasDistinctEditTime(state.createdAt, state.updatedAt)
    val formattedUpdated = remember(state.updatedAt, todayTimeTemplate, yesterdayLabel, is24Hour, today, zoneId, locale) {
        NoteDateFormatter.formatTimestamp(
            epochMillis = state.updatedAt,
            todayWithTimeTemplate = todayTimeTemplate,
            yesterdayLabel = yesterdayLabel,
            is24Hour = is24Hour,
            today = today,
            zoneId = zoneId,
            locale = locale
        ).replaceFirstChar { it.lowercase(locale) }
    }
    val formattedCreated = remember(state.createdAt, todayTimeTemplate, yesterdayLabel, is24Hour, today, zoneId, locale) {
        NoteDateFormatter.formatTimestamp(
            epochMillis = state.createdAt,
            todayWithTimeTemplate = todayTimeTemplate,
            yesterdayLabel = yesterdayLabel,
            is24Hour = is24Hour,
            today = today,
            zoneId = zoneId,
            locale = locale
        ).replaceFirstChar { it.lowercase(locale) }
    }
    val dateMetadataText = when {
        hasDistinctEdit && formattedUpdated.isNotEmpty() && formattedCreated.isNotEmpty() ->
            stringResource(R.string.editor_meta_edited_created, formattedUpdated, formattedCreated)
        formattedCreated.isNotEmpty() ->
            stringResource(R.string.editor_meta_created, formattedCreated)
        formattedUpdated.isNotEmpty() ->
            stringResource(R.string.editor_meta_created, formattedUpdated)
        else -> ""
    }
    val targetEditorBg = noteColor.editorBackground(darkTheme, MaterialTheme.colorScheme.background)
    val editorBackground = key(state.noteId) {
        val animated by animateColorAsState(
            targetValue = targetEditorBg,
            animationSpec = tween(220),
            label = "note_editor_background"
        )
        animated
    }
    val boldVisualTransformation = remember { BoldMarkdownVisualTransformation() }

    var showColorPicker by remember(state.noteId) { mutableStateOf(false) }
    var isBoldTypingMode by remember(state.noteId) { mutableStateOf(false) }
    // Lock ALL text field focus when opening an existing note so Android/Compose can NEVER
    // auto-focus a field or pop up the keyboard while reading. Unlocks on the user's first touch.
    var allowTitleFocus by remember(state.noteId) { mutableStateOf(false) }
    var allowBodyFocus by remember(state.noteId) { mutableStateOf(state.isNewNote) }
    // Non-snapshot holder so onGloballyPositioned updates during IME/layout never trigger recompositions.
    val hitTestBounds = remember(state.noteId) { EditorHitTestBounds() }

    BackHandler(enabled = showColorPicker) {
        showColorPicker = false
    }

    // Per-block FocusRequesters and TextFieldValues (preserves exact selection for Bold button!)
    val focusRequesters = remember(state.noteId) { mutableStateMapOf<String, FocusRequester>() }
    val fieldValues = remember(state.noteId) { mutableStateMapOf<String, TextFieldValue>() }

    // Opening an existing note must NEVER automatically pop up the keyboard.
    // Once the first layout frame settles without auto-focus, unlock focusability so the user's
    // very first tap on any text engages immediately with 0 recomposition delay.
    LaunchedEffect(state.noteId, state.isLoaded) {
        if (!state.isNewNote && state.focusRequestCounter == 0) {
            allowTitleFocus = false
            allowBodyFocus = false
            focusManager.clearFocus(force = true)
            keyboardController?.hide()
            if (state.isLoaded) {
                withFrameNanos { }
                allowTitleFocus = true
                allowBodyFocus = true
            }
        }
    }

    // Focus straight into the active content block ONLY when creating a new note (focusRequestCounter = 1)
    // or when explicitly splitting/toggling blocks while editing (focusRequestCounter > 0).
    LaunchedEffect(state.noteId, state.focusRequestCounter, state.isLoaded) {
        if (state.isLoaded && !state.isReadOnly && state.focusRequestCounter > 0 && state.blocks.isNotEmpty()) {
            allowBodyFocus = true
            val targetIdx = state.focusedBlockIndex.coerceIn(0, state.blocks.lastIndex)
            val targetBlock = state.blocks[targetIdx]
            val targetUid = targetBlock.uid
            state.pendingCursorOffset?.let { offset ->
                val clamped = offset.coerceIn(0, targetBlock.text.length)
                fieldValues[targetUid] = TextFieldValue(targetBlock.text, TextRange(clamped))
            }
            if (state.isNewNote && state.focusRequestCounter == 1) {
                delay(120L)
            }
            focusRequesters[targetUid]?.let { req ->
                runCatching {
                    req.requestFocus()
                    keyboardController?.show()
                }
            }
            allowTitleFocus = true
        }
    }

    DisposableEffect(state.noteId) {
        onDispose { onFlushSave() }
    }

    fun applyBoldToFocusedBlock() {
        if (state.isReadOnly || state.blocks.isEmpty()) return
        val idx = state.focusedBlockIndex.coerceIn(0, state.blocks.lastIndex)
        val block = state.blocks[idx]
        val currentValue = fieldValues[block.uid] ?: TextFieldValue(block.text, TextRange(block.text.length))

        if (!currentValue.selection.collapsed) {
            val toggled = NoteFormatting.toggleBold(currentValue)
            fieldValues[block.uid] = toggled
            onBlockTextChange(idx, toggled.text)
            isBoldTypingMode = NoteFormatting.isSelectionFullyBold(toggled.text, toggled.selection)
        } else {
            val currentlyInBold = NoteFormatting.isCursorInBold(currentValue.text, currentValue.selection.start)
            if (isBoldTypingMode || currentlyInBold) {
                isBoldTypingMode = false
                if (currentlyInBold) {
                    fieldValues[block.uid] = NoteFormatting.exitBoldAtCursor(currentValue)
                }
            } else {
                isBoldTypingMode = true
            }
        }
    }

    val autoTitlePreview = remember(state.hasManualTitle, state.title, state.blocks) {
        if (!state.hasManualTitle && state.title.isBlank()) {
            NoteFormatting.autoGenerateTitleFromBlocks(state.blocks)
        } else {
            ""
        }
    }
    val colorRows = remember { NoteColor.entries.chunked(5) }

    Box(
        modifier = modifier
            .fillMaxSize()
            .onGloballyPositioned { hitTestBounds.rootOffset = it.positionInRoot() }
            .pointerInput(state.noteId) {
                awaitPointerEventScope {
                    while (true) {
                        val event = awaitPointerEvent(PointerEventPass.Initial)
                        val down = event.changes.firstOrNull { it.pressed && !it.previousPressed }
                        if (down != null) {
                            // Unlock text focus on deliberate user touch (scrolling still won't open IME,
                            // while tapping any word/title focuses immediately).
                            if (!allowBodyFocus) allowBodyFocus = true
                            if (!allowTitleFocus) allowTitleFocus = true
                            if (showColorPicker) {
                                val rootPos = down.position + hitTestBounds.rootOffset
                                val insidePicker = hitTestBounds.colorPickerBounds?.contains(rootPos) == true
                                val insidePaletteBtn = hitTestBounds.paletteButtonBounds?.contains(rootPos) == true
                                if (!insidePicker && !insidePaletteBtn) {
                                    showColorPicker = false
                                }
                            }
                        }
                    }
                }
            }
    ) {
    val topBarScrollBehavior = TopAppBarDefaults.enterAlwaysScrollBehavior()
    Scaffold(
        modifier = Modifier
            .fillMaxSize()
            .then(
                if (collapseTopBarOnScroll) {
                    Modifier.nestedScroll(topBarScrollBehavior.nestedScrollConnection)
                } else {
                    Modifier
                }
            ),
        containerColor = editorBackground,
        // Keep bottom inset out of Scaffold innerPadding so imePadding() sits 0dp flush on the
        // keyboard (no double navigation-bar gap below the docked formatting bar).
        contentWindowInsets = WindowInsets.statusBars.only(WindowInsetsSides.Top)
            .union(WindowInsets.navigationBars.only(WindowInsetsSides.Horizontal)),
        topBar = {
            TopAppBar(
                scrollBehavior = if (collapseTopBarOnScroll) topBarScrollBehavior else null,
                windowInsets = WindowInsets.statusBars.only(WindowInsetsSides.Top)
                    .union(WindowInsets.navigationBars.only(WindowInsetsSides.Horizontal)),
                title = {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        // Tappable color swatch button right in the top bar (opens anchored palette)
                        IconButton(
                            onClick = {
                                if (!state.isReadOnly) {
                                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    showColorPicker = !showColorPicker
                                }
                            },
                            enabled = !state.isReadOnly,
                            modifier = Modifier
                                .size(38.dp)
                                .onGloballyPositioned { hitTestBounds.paletteButtonBounds = it.boundsInRoot() }
                        ) {
                            Box(
                                contentAlignment = Alignment.Center,
                                modifier = Modifier
                                    .size(22.dp)
                                    .clip(CircleShape)
                                    .background(noteColor.swatch(darkTheme))
                                    .border(
                                        width = if (showColorPicker) 2.dp else 1.dp,
                                        color = if (showColorPicker) {
                                            MaterialTheme.colorScheme.primary
                                        } else {
                                            MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.35f)
                                        },
                                        shape = CircleShape
                                    )
                            ) {
                                // Invisible Icon carries accessibility & test contentDescription
                                Icon(
                                    imageVector = Icons.Rounded.Check,
                                    contentDescription = stringResource(R.string.action_note_color),
                                    tint = androidx.compose.ui.graphics.Color.Transparent,
                                    modifier = Modifier.size(1.dp)
                                )
                            }
                        }
                        if (state.isReadOnly) {
                            Surface(
                                color = MaterialTheme.colorScheme.tertiaryContainer,
                                contentColor = MaterialTheme.colorScheme.onTertiaryContainer,
                                shape = RoundedCornerShape(14.dp)
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Lock,
                                        contentDescription = null,
                                        modifier = Modifier.size(14.dp)
                                    )
                                    Text(
                                        text = stringResource(R.string.badge_read_only),
                                        style = MaterialTheme.typography.labelMedium
                                    )
                                }
                            }
                        }
                    }
                },
                navigationIcon = {
                    if (showBackButton) {
                        IconButton(
                            onClick = {
                                onFlushSave()
                                onBack()
                            }
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                                contentDescription = stringResource(R.string.action_back)
                            )
                        }
                    }
                },
                actions = {
                    if (!state.isReadOnly) {
                        IconToggleButton(
                            checked = state.isPinned,
                            onCheckedChange = {
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                onTogglePin()
                            }
                        ) {
                            Icon(
                                imageVector = if (state.isPinned) Icons.Rounded.PushPin else Icons.Outlined.PushPin,
                                contentDescription = stringResource(
                                    if (state.isPinned) R.string.action_unpin else R.string.action_pin
                                ),
                                tint = if (state.isPinned) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        IconButton(
                            onClick = {
                                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                onToggleReadOnly()
                            }
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Lock,
                                contentDescription = stringResource(R.string.action_lock),
                                tint = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                    IconButton(
                        onClick = {
                            val content = shareTextProvider()
                            if (content.isNotBlank()) {
                                val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                                clipboard?.setPrimaryClip(ClipData.newPlainText(state.effectiveTitleForSave, content))
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                Toast.makeText(context, copiedToastText, Toast.LENGTH_SHORT).show()
                            }
                        }
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.ContentCopy,
                            contentDescription = stringResource(R.string.action_copy_all),
                            tint = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    IconButton(
                        onClick = {
                            val content = shareTextProvider()
                            if (content.isNotBlank()) {
                                val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(Intent.EXTRA_TEXT, content)
                                    val subj = state.effectiveTitleForSave
                                    if (subj.isNotBlank()) putExtra(Intent.EXTRA_SUBJECT, subj)
                                }
                                context.startActivity(Intent.createChooser(sendIntent, shareTitle))
                            }
                        }
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Share,
                            contentDescription = stringResource(R.string.action_share),
                            tint = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    IconButton(
                        onClick = {
                            haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                            onDelete()
                        }
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Delete,
                            contentDescription = stringResource(R.string.action_delete),
                            tint = MaterialTheme.colorScheme.error
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = editorBackground
                )
            )
        }
    ) { innerPadding ->
        val imeVisible = WindowInsets.isImeVisible
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .consumeWindowInsets(innerPadding)
                .imePadding()
        ) {
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .verticalScroll(scrollState)
                        .padding(horizontal = 22.dp)
                        .widthIn(max = 720.dp)
                        .align(Alignment.TopCenter)
                ) {
                AnimatedVisibility(
                    visible = state.isConflictCopy,
                    enter = fadeIn(),
                    exit = fadeOut()
                ) {
                    Surface(
                        color = semantics.warningContainer,
                        contentColor = semantics.onWarningContainer,
                        shape = RoundedCornerShape(18.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 14.dp)
                    ) {
                        Row(
                            modifier = Modifier.padding(14.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            verticalAlignment = Alignment.Top
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Info,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Text(
                                text = stringResource(R.string.conflict_banner),
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                    }
                }

                if (state.isReadOnly) {
                    // Read-only mode: renders rich bold, numbered lists, and locked checkboxes
                    // inside SelectionContainer -> keyboard NEVER opens, text can be selected/copied.
                    SelectionContainer {
                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            val displayTitle = state.effectiveTitleForSave
                            if (displayTitle.isNotBlank()) {
                                Text(
                                    text = displayTitle,
                                    style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Bold),
                                    color = MaterialTheme.colorScheme.onBackground
                                )
                            }
                            if (dateMetadataText.isNotEmpty()) {
                                Text(
                                    text = dateMetadataText,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.72f),
                                    modifier = Modifier.padding(bottom = 4.dp)
                                )
                            } else if (displayTitle.isNotBlank()) {
                                Spacer(modifier = Modifier.height(6.dp))
                            }
                            var readOnlyOrdinal = 0
                            state.blocks.forEach { block ->
                                if (block.type == NoteBlockType.NUMBERED) {
                                    readOnlyOrdinal++
                                } else {
                                    readOnlyOrdinal = 0
                                }
                                val num = readOnlyOrdinal
                                key(block.uid) {
                                    val rendered = remember(block.text) {
                                        NoteFormatting.renderInlineBold(block.text)
                                    }
                                    when (block.type) {
                                        NoteBlockType.CHECKBOX -> {
                                            Row(
                                                verticalAlignment = Alignment.Top,
                                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                                            ) {
                                                Icon(
                                                    imageVector = if (block.isChecked) Icons.Outlined.CheckBox else Icons.Outlined.CheckBoxOutlineBlank,
                                                    contentDescription = null,
                                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                                    modifier = Modifier
                                                        .padding(top = 1.dp)
                                                        .size(22.dp)
                                                )
                                                Text(
                                                    text = rendered,
                                                    style = MaterialTheme.typography.bodyLarge.copy(
                                                        textDecoration = if (block.isChecked) TextDecoration.LineThrough else TextDecoration.None
                                                    ),
                                                    color = if (block.isChecked) {
                                                        MaterialTheme.colorScheme.onSurfaceVariant
                                                    } else {
                                                        MaterialTheme.colorScheme.onBackground
                                                    }
                                                )
                                            }
                                        }
                                        NoteBlockType.NUMBERED -> {
                                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                Text(
                                                    text = "$num.",
                                                    style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.SemiBold),
                                                    color = MaterialTheme.colorScheme.primary
                                                )
                                                Text(
                                                    text = rendered,
                                                    style = MaterialTheme.typography.bodyLarge,
                                                    color = MaterialTheme.colorScheme.onBackground
                                                )
                                            }
                                        }
                                        NoteBlockType.PARAGRAPH -> {
                                            Text(
                                                text = rendered,
                                                style = MaterialTheme.typography.bodyLarge,
                                                color = MaterialTheme.colorScheme.onBackground
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                } else {
                    // Optional Title field (auto-derived if left blank, never steals initial new-note focus!)
                    Box(modifier = Modifier.fillMaxWidth()) {
                        if (state.title.isEmpty()) {
                            Text(
                                text = autoTitlePreview.ifBlank { stringResource(R.string.editor_title_hint) },
                                style = MaterialTheme.typography.headlineSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.5f)
                            )
                        }
                        BasicTextField(
                            value = state.title,
                            onValueChange = onTitleChange,
                            textStyle = MaterialTheme.typography.headlineSmall.copy(
                                color = MaterialTheme.colorScheme.onBackground,
                                fontWeight = FontWeight.Bold
                            ),
                            cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
                            keyboardOptions = KeyboardOptions(
                                capitalization = KeyboardCapitalization.Sentences
                            ),
                            modifier = Modifier
                                .fillMaxWidth()
                                .focusProperties { canFocus = allowTitleFocus }
                        )
                    }

                    if (dateMetadataText.isNotEmpty()) {
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = dateMetadataText,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.72f)
                        )
                        Spacer(modifier = Modifier.height(12.dp))
                    } else {
                        Spacer(modifier = Modifier.height(14.dp))
                    }

                    // Interactive structured content blocks (Paragraphs, Checkboxes, Numbered Lists, Bold)
                    Column(
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .defaultMinSize(minHeight = 320.dp)
                            .clickable(
                                interactionSource = null,
                                indication = null
                            ) {
                                // Tapping empty canvas below lines unlocks focus and focuses the last line
                                allowBodyFocus = true
                                allowTitleFocus = true
                                val last = state.blocks.lastOrNull() ?: return@clickable
                                focusRequesters[last.uid]?.let { runCatching { it.requestFocus() } }
                            }
                            .padding(bottom = 48.dp)
                    ) {
                        var runningOrdinal = 0
                        state.blocks.forEachIndexed { idx, block ->
                            if (block.type == NoteBlockType.NUMBERED) {
                                runningOrdinal++
                            } else {
                                runningOrdinal = 0
                            }
                            val ordinal = runningOrdinal
                            key(block.uid) {
                                val req = remember(block.uid) {
                                    focusRequesters.getOrPut(block.uid) { FocusRequester() }
                                }
                                NoteBlockRow(
                                    block = block,
                                    needsStartBackspaceSentinel = idx > 0 || block.type != NoteBlockType.PARAGRAPH,
                                    numberedOrdinal = ordinal,
                                    showEmptyHint = idx == 0 && state.blocks.size == 1 && block.text.isEmpty(),
                                    fieldValues = fieldValues,
                                    pendingCursorOffset = state.pendingCursorOffset?.takeIf { idx == state.focusedBlockIndex },
                                    allowBodyFocus = allowBodyFocus,
                                    focusRequester = req,
                                    boldVisualTransformation = boldVisualTransformation,
                                    onToggleCheckbox = {
                                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                        onToggleBlockCheckbox(idx)
                                    },
                                    onValueChange = { previousVal, rawUpdated ->
                                        val updated = NoteFormatting.applyBoldTypingDelta(
                                            previous = previousVal,
                                            updated = rawUpdated,
                                            boldTypingActive = isBoldTypingMode
                                        )
                                        fieldValues[block.uid] = updated
                                        if (updated.text != block.text) {
                                            if (updated.text.contains('\n')) {
                                                isBoldTypingMode = false
                                            }
                                            onBlockTextChange(idx, updated.text)
                                        } else {
                                            // Cursor moved without typing -> sync bold button state
                                            isBoldTypingMode = NoteFormatting.isCursorInBold(
                                                updated.text,
                                                updated.selection.start
                                            )
                                        }
                                    },
                                    onFocused = { onBlockFocused(idx) },
                                    onBackspaceAtStart = { onBlockBackspaceAtStart(idx) }
                                )
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(24.dp))
                if (!imeVisible && !state.isReadOnly) {
                    Spacer(modifier = Modifier.windowInsetsBottomHeight(WindowInsets.navigationBars))
                }
                }

                // Anchored Color Picker Popover right below the TopAppBar swatch button
                androidx.compose.animation.AnimatedVisibility(
                    visible = showColorPicker && !state.isReadOnly,
                    enter = fadeIn(animationSpec = tween(150)) + scaleIn(
                        initialScale = 0.92f,
                        transformOrigin = TransformOrigin(0.15f, 0f),
                        animationSpec = tween(160)
                    ),
                    exit = fadeOut(animationSpec = tween(120)) + scaleOut(
                        targetScale = 0.92f,
                        transformOrigin = TransformOrigin(0.15f, 0f),
                        animationSpec = tween(120)
                    ),
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(start = 12.dp, top = 4.dp)
                ) {
                    Box(modifier = Modifier.padding(6.dp)) {
                        val pickerShape = RoundedCornerShape(26.dp)
                        Surface(
                            color = if (darkTheme) {
                                MaterialTheme.colorScheme.surfaceContainerHighest
                            } else {
                                MaterialTheme.colorScheme.surfaceContainerLowest
                            },
                            shape = pickerShape,
                            border = kluddraRaisedBorder(isColoredSurface = false),
                            shadowElevation = 0.dp,
                            modifier = Modifier
                                .kluddraCardShadow(
                                    elevation = if (darkTheme) 12.dp else 9.dp,
                                    shape = pickerShape
                                )
                                .onGloballyPositioned { hitTestBounds.colorPickerBounds = it.boundsInRoot() }
                        ) {
                            Column(
                                modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                colorRows.forEach { rowColors ->
                                    Row(
                                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        rowColors.forEach { option ->
                                            val selected = option.key == noteColor.key
                                            Surface(
                                                onClick = {
                                                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                                    onSelectColor(option)
                                                    showColorPicker = false
                                                },
                                                color = option.swatch(darkTheme),
                                                shape = CircleShape,
                                                border = if (selected) {
                                                    BorderStroke(2.5.dp, MaterialTheme.colorScheme.primary)
                                                } else {
                                                    BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
                                                },
                                                modifier = Modifier
                                                    .size(36.dp)
                                                    .testTag("note_color_${option.key}")
                                            ) {
                                                if (selected) {
                                                    Box(contentAlignment = Alignment.Center) {
                                                        Icon(
                                                            imageVector = Icons.Rounded.Check,
                                                            contentDescription = null,
                                                            tint = option.onContainer(darkTheme),
                                                            modifier = Modifier.size(18.dp)
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Docked bottom bar (physically BELOW the scroll area, never overlaps text!):
            // Isolated in its own composable so reading fieldValues[focusedUid] for the Bold toggle
            // never triggers recomposition of the entire NoteEditorScreen on every keystroke/cursor move.
            EditorDockedBottomBar(
                isReadOnly = state.isReadOnly,
                imeVisible = imeVisible,
                collapseTopBarOnScroll = collapseTopBarOnScroll,
                darkTheme = darkTheme,
                focusedBlock = state.blocks.getOrNull(state.focusedBlockIndex),
                fieldValues = fieldValues,
                isBoldTypingMode = isBoldTypingMode,
                onToggleReadOnly = onToggleReadOnly,
                onApplyBold = ::applyBoldToFocusedBlock,
                onToggleListType = onToggleListType,
                onHideKeyboard = {
                    focusManager.clearFocus(force = true)
                    keyboardController?.hide()
                }
            )
        }
    }
    }
}

@Composable
private fun EditorDockedBottomBar(
    isReadOnly: Boolean,
    imeVisible: Boolean,
    collapseTopBarOnScroll: Boolean,
    darkTheme: Boolean,
    focusedBlock: NoteBlock?,
    fieldValues: SnapshotStateMap<String, TextFieldValue>,
    isBoldTypingMode: Boolean,
    onToggleReadOnly: () -> Unit,
    onApplyBold: () -> Unit,
    onToggleListType: (NoteBlockType, Int) -> Unit,
    onHideKeyboard: () -> Unit
) {
    val haptic = LocalHapticFeedback.current
    val isBoldButtonActive by remember(focusedBlock?.uid, isBoldTypingMode) {
        derivedStateOf {
            val focusedFieldVal = focusedBlock?.let { fieldValues[it.uid] }
            if (focusedFieldVal != null && !focusedFieldVal.selection.collapsed) {
                NoteFormatting.isSelectionFullyBold(focusedFieldVal.text, focusedFieldVal.selection)
            } else {
                isBoldTypingMode || (
                    focusedFieldVal != null &&
                        NoteFormatting.isCursorInBold(focusedFieldVal.text, focusedFieldVal.selection.start)
                    )
            }
        }
    }

    AnimatedVisibility(
        visible = isReadOnly || (imeVisible && !collapseTopBarOnScroll),
        enter = fadeIn(tween(130)) + expandVertically(animationSpec = tween(150)),
        exit = fadeOut(tween(100)) + shrinkVertically(animationSpec = tween(120))
    ) {
        Surface(
            color = if (darkTheme) {
                MaterialTheme.colorScheme.surfaceContainerHigh
            } else {
                MaterialTheme.colorScheme.surfaceContainerLowest
            },
            contentColor = MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .then(if (!imeVisible) Modifier.navigationBarsPadding() else Modifier)
            ) {
                HorizontalDivider(
                    thickness = 1.dp,
                    color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.45f)
                )
                if (isReadOnly) {
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 8.dp)
                    ) {
                        FilledTonalButton(
                            onClick = {
                                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                onToggleReadOnly()
                            }
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.LockOpen,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.size(8.dp))
                            Text(stringResource(R.string.action_unlock))
                        }
                    }
                } else {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 10.dp, vertical = 4.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            IconToggleButton(
                                checked = isBoldButtonActive,
                                onCheckedChange = {
                                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    onApplyBold()
                                }
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.FormatBold,
                                    contentDescription = stringResource(R.string.format_bold),
                                    tint = if (isBoldButtonActive) {
                                        MaterialTheme.colorScheme.primary
                                    } else {
                                        MaterialTheme.colorScheme.onSurface
                                    }
                                )
                            }

                            IconToggleButton(
                                checked = focusedBlock?.type == NoteBlockType.CHECKBOX,
                                onCheckedChange = {
                                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    val cursor = focusedBlock?.let { fieldValues[it.uid]?.selection?.start } ?: -1
                                    onToggleListType(NoteBlockType.CHECKBOX, cursor)
                                }
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.CheckBox,
                                    contentDescription = stringResource(R.string.format_checklist),
                                    tint = if (focusedBlock?.type == NoteBlockType.CHECKBOX) {
                                        MaterialTheme.colorScheme.primary
                                    } else {
                                        MaterialTheme.colorScheme.onSurface
                                    }
                                )
                            }

                            IconToggleButton(
                                checked = focusedBlock?.type == NoteBlockType.NUMBERED,
                                onCheckedChange = {
                                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    val cursor = focusedBlock?.let { fieldValues[it.uid]?.selection?.start } ?: -1
                                    onToggleListType(NoteBlockType.NUMBERED, cursor)
                                }
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.FormatListNumbered,
                                    contentDescription = stringResource(R.string.format_numbered_list),
                                    tint = if (focusedBlock?.type == NoteBlockType.NUMBERED) {
                                        MaterialTheme.colorScheme.primary
                                    } else {
                                        MaterialTheme.colorScheme.onSurface
                                    }
                                )
                            }
                        }

                        IconButton(onClick = onHideKeyboard) {
                            Icon(
                                imageVector = Icons.Outlined.KeyboardHide,
                                contentDescription = "Hide keyboard",
                                tint = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }
        }
    }
}

private const val BACKSPACE_SENTINEL = "\u200B"

@Composable
private fun NoteBlockRow(
    block: NoteBlock,
    needsStartBackspaceSentinel: Boolean,
    numberedOrdinal: Int,
    showEmptyHint: Boolean,
    fieldValues: SnapshotStateMap<String, TextFieldValue>,
    pendingCursorOffset: Int?,
    allowBodyFocus: Boolean,
    focusRequester: FocusRequester,
    boldVisualTransformation: BoldMarkdownVisualTransformation,
    onToggleCheckbox: () -> Unit,
    onValueChange: (previous: TextFieldValue, updated: TextFieldValue) -> Unit,
    onFocused: () -> Unit,
    onBackspaceAtStart: () -> Unit
) {
    val semantics = LocalKluddraSemantics.current
    // Read fieldValues[block.uid] strictly inside NoteBlockRow so typing or tapping inside one
    // block ONLY recomposes this single row instead of the entire NoteEditorScreen.
    val storedVal = fieldValues[block.uid]
    val tfValue = if (storedVal != null && storedVal.text == block.text) {
        storedVal
    } else {
        val defaultCursor = pendingCursorOffset
            ?.coerceIn(0, block.text.length)
            ?: block.text.length
        TextFieldValue(block.text, TextRange(defaultCursor)).also {
            fieldValues[block.uid] = it
        }
    }
    // Zero-width sentinel inserted ONLY when cursor is collapsed at position 0 of a block that can
    // convert/merge upward on Backspace. This guarantees Android soft keyboards (Samsung Keyboard,
    // Gboard, SwiftKey) ALWAYS fire onValueChange when Backspace is pressed at start of line,
    // while keeping clipboard Copy/Paste 100% free of zero-width characters when selecting text.
    val useSentinel = needsStartBackspaceSentinel && tfValue.selection.collapsed && tfValue.selection.start == 0
    val displayValue = if (useSentinel) {
        TextFieldValue(
            text = BACKSPACE_SENTINEL + tfValue.text,
            selection = TextRange(1)
        )
    } else {
        tfValue
    }
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.Top,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        when (block.type) {
            NoteBlockType.CHECKBOX -> {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .size(32.dp)
                        .clip(CircleShape)
                        .clickable(onClick = onToggleCheckbox)
                ) {
                    Icon(
                        imageVector = if (block.isChecked) {
                            Icons.Outlined.CheckBox
                        } else {
                            Icons.Outlined.CheckBoxOutlineBlank
                        },
                        contentDescription = null,
                        tint = if (block.isChecked) {
                            semantics.success
                        } else {
                            MaterialTheme.colorScheme.primary
                        },
                        modifier = Modifier.size(22.dp)
                    )
                }
            }
            NoteBlockType.NUMBERED -> {
                Text(
                    text = "$numberedOrdinal.",
                    style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.SemiBold),
                    color = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.padding(end = 4.dp)
                )
            }
            NoteBlockType.PARAGRAPH -> Unit
        }

        Box(
            modifier = Modifier
                .weight(1f)
                .padding(top = if (block.type == NoteBlockType.CHECKBOX) 5.dp else 0.dp)
        ) {
            if (showEmptyHint) {
                Text(
                    text = stringResource(R.string.editor_body_hint),
                    style = MaterialTheme.typography.bodyLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.55f)
                )
            }
            BasicTextField(
                value = displayValue,
                onValueChange = { raw ->
                    if (useSentinel) {
                        if (!raw.text.startsWith(BACKSPACE_SENTINEL)) {
                            // Soft keyboard deleted the leading sentinel -> Backspace at start of line!
                            onBackspaceAtStart()
                            return@BasicTextField
                        }
                        val cleanText = raw.text.removePrefix(BACKSPACE_SENTINEL)
                        val start = (raw.selection.start - 1).coerceIn(0, cleanText.length)
                        val end = (raw.selection.end - 1).coerceIn(0, cleanText.length)
                        onValueChange(tfValue, TextFieldValue(cleanText, TextRange(start, end)))
                    } else {
                        val cleaned = raw.text.replace(BACKSPACE_SENTINEL, "")
                        if (cleaned.length != raw.text.length) {
                            val s = raw.selection.start.coerceIn(0, cleaned.length)
                            val e = raw.selection.end.coerceIn(0, cleaned.length)
                            onValueChange(tfValue, TextFieldValue(cleaned, TextRange(s, e)))
                        } else {
                            onValueChange(tfValue, raw)
                        }
                    }
                },
                visualTransformation = boldVisualTransformation,
                textStyle = MaterialTheme.typography.bodyLarge.copy(
                    color = if (block.type == NoteBlockType.CHECKBOX && block.isChecked) {
                        MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.7f)
                    } else {
                        MaterialTheme.colorScheme.onBackground
                    },
                    textDecoration = if (block.type == NoteBlockType.CHECKBOX && block.isChecked) {
                        TextDecoration.LineThrough
                    } else {
                        TextDecoration.None
                    }
                ),
                cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
                keyboardOptions = KeyboardOptions(
                    capitalization = KeyboardCapitalization.Sentences
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .focusProperties { canFocus = allowBodyFocus }
                    .focusRequester(focusRequester)
                    .onFocusChanged { fs ->
                        if (fs.isFocused) onFocused()
                    }
                    .onPreviewKeyEvent { event ->
                        if (event.type == KeyEventType.KeyDown &&
                            event.key == Key.Backspace &&
                            needsStartBackspaceSentinel &&
                            tfValue.selection.collapsed &&
                            tfValue.selection.start == 0
                        ) {
                            onBackspaceAtStart()
                            true
                        } else {
                            false
                        }
                    }
            )
        }
    }
}
