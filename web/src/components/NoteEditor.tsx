import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bold,
  Check,
  CheckSquare,
  ListOrdered,
  Lock,
  LockOpen,
  Palette,
  Pin,
  PinOff,
  Trash2,
  Type,
} from 'lucide-react';
import {
  nextBlockUid,
  numberForIndex,
  parseBlocks,
  parseInlineBold,
  serializeBlocks,
  toggleBoldInRange,
  type NoteBlock,
  type NoteBlockType,
} from '../lib/noteFormatting';
import type { Translations } from '../lib/i18n';
import { NOTE_COLOR_KEYS, type Note, type NoteColorKey } from '../types';

interface NoteEditorProps {
  note: Note;
  t: Translations;
  onSaveContent: (noteId: string, title: string, body: string) => void;
  onChangeColor: (noteId: string, color: NoteColorKey) => void;
  onTogglePin: (noteId: string, nextPinned: boolean) => void;
  onToggleLock: (noteId: string, nextLocked: boolean) => void;
  onTrash: (noteId: string) => void;
  onBackMobile: () => void;
}

function FormattedSegments({ text }: { text: string }) {
  const segs = parseInlineBold(text);
  return (
    <>
      {segs.map((s, i) =>
        s.bold ? <strong key={i}>{s.text}</strong> : <span key={i}>{s.text}</span>
      )}
    </>
  );
}

export function NoteEditor({
  note,
  t,
  onSaveContent,
  onChangeColor,
  onTogglePin,
  onToggleLock,
  onTrash,
  onBackMobile,
}: NoteEditorProps) {
  const [title, setTitle] = useState(note.title);
  const [blocks, setBlocks] = useState<NoteBlock[]>(() => parseBlocks(note.body));
  const [activeBlockIndex, setActiveBlockIndex] = useState(0);
  const [showColors, setShowColors] = useState(false);
  const [dirty, setDirty] = useState(false);

  const editorCardRef = useRef<HTMLDivElement>(null);
  const inputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<{ noteId: string; title: string; body: string } | null>(null);
  const latestLocalRef = useRef({ title, blocks });
  latestLocalRef.current = { title, blocks };
  const onSaveContentRef = useRef(onSaveContent);
  onSaveContentRef.current = onSaveContent;
  const lastNoteIdRef = useRef(note.id);
  const lastSyncedVersionRef = useRef(`${note.id}:${note.version}:${note.updated_at}`);

  // Reset editor state ONLY when switching notes OR when an external sync from another device
  // delivers different content while the user is NOT actively focused/typing in this editor.
  // Never remount <input> elements during auto-save or background sync!
  useEffect(() => {
    const versionKey = `${note.id}:${note.version}:${note.updated_at}`;
    const switched = lastNoteIdRef.current !== note.id;

    if (switched) {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (pendingSaveRef.current) {
        const p = pendingSaveRef.current;
        pendingSaveRef.current = null;
        onSaveContentRef.current(p.noteId, p.title, p.body);
      }
      setTitle(note.title);
      setBlocks(parseBlocks(note.body));
      setActiveBlockIndex(0);
      setDirty(false);
      setShowColors(false);
      lastNoteIdRef.current = note.id;
      lastSyncedVersionRef.current = versionKey;
      return;
    }

    if (versionKey !== lastSyncedVersionRef.current) {
      lastSyncedVersionRef.current = versionKey;
      const isActivelyFocused = Boolean(
        editorCardRef.current &&
          document.activeElement &&
          editorCardRef.current.contains(document.activeElement)
      );
      if (dirty || pendingSaveRef.current !== null || isActivelyFocused) {
        return;
      }
      const curTitle = latestLocalRef.current.title;
      const curBody = serializeBlocks(latestLocalRef.current.blocks);
      if (note.title !== curTitle || note.body !== curBody) {
        setTitle(note.title);
        // Preserve existing block UIDs by index so React never unnecessarily unmounts <input> nodes
        setBlocks((prev) => {
          const parsed = parseBlocks(note.body);
          return parsed.map((b, i) => (prev[i] ? { ...b, uid: prev[i].uid } : b));
        });
      }
    }
  }, [note.id, note.title, note.body, note.version, note.updated_at, dirty]);

  // Flush any pending save ONLY on true component unmount (empty deps via onSaveContentRef)
  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (pendingSaveRef.current) {
        const p = pendingSaveRef.current;
        pendingSaveRef.current = null;
        onSaveContentRef.current(p.noteId, p.title, p.body);
      }
    };
  }, []);

  const scheduleSave = (nextTitle: string, nextBlocks: NoteBlock[]) => {
    if (note.is_read_only) return;
    setDirty(true);
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    const targetId = note.id;
    const serialized = serializeBlocks(nextBlocks);
    pendingSaveRef.current = { noteId: targetId, title: nextTitle, body: serialized };
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      pendingSaveRef.current = null;
      onSaveContentRef.current(targetId, nextTitle, serialized);
      setDirty(false);
    }, 350);
  };

  const focusBlock = (uid: string, caretPos?: number) => {
    requestAnimationFrame(() => {
      const el = inputRefs.current.get(uid);
      if (el) {
        el.focus();
        const pos = caretPos ?? el.value.length;
        el.setSelectionRange(pos, pos);
      }
    });
  };

  const updateBlockText = (idx: number, newText: string) => {
    const next = blocks.map((b, i) => (i === idx ? { ...b, text: newText } : b));
    setBlocks(next);
    scheduleSave(title, next);
  };

  const toggleBlockCheck = (idx: number) => {
    if (note.is_read_only) return;
    const next = blocks.map((b, i) => (i === idx ? { ...b, isChecked: !b.isChecked } : b));
    setBlocks(next);
    scheduleSave(title, next);
  };

  const setActiveBlockType = (type: NoteBlockType) => {
    if (note.is_read_only) return;
    const idx = Math.min(activeBlockIndex, blocks.length - 1);
    const cur = blocks[idx];
    const nextType: NoteBlockType = cur.type === type ? 'paragraph' : type;
    const next = blocks.map((b, i) =>
      i === idx ? { ...b, type: nextType, isChecked: nextType === 'checkbox' ? b.isChecked : false } : b
    );
    setBlocks(next);
    scheduleSave(title, next);
    focusBlock(next[idx].uid);
  };

  const applyBoldToActive = () => {
    if (note.is_read_only) return;
    const idx = Math.min(activeBlockIndex, blocks.length - 1);
    const block = blocks[idx];
    const el = inputRefs.current.get(block.uid);
    const start = el?.selectionStart ?? block.text.length;
    const end = el?.selectionEnd ?? block.text.length;
    const res = toggleBoldInRange(block.text, start, end);
    const next = blocks.map((b, i) => (i === idx ? { ...b, text: res.text } : b));
    setBlocks(next);
    scheduleSave(title, next);
    requestAnimationFrame(() => {
      if (el) {
        el.focus();
        el.setSelectionRange(res.selectionStart, res.selectionEnd);
      }
    });
  };

  const handleBlockKeyDown = (idx: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (note.is_read_only) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      applyBoldToActive();
      return;
    }

    const block = blocks[idx];
    const el = e.currentTarget;
    const caret = el.selectionStart ?? block.text.length;

    if (e.key === 'Enter') {
      e.preventDefault();
      // Pressing Enter on an empty checkbox/numbered item exits list mode cleanly
      if (block.type !== 'paragraph' && block.text.trim() === '') {
        const next = blocks.map((b, i) => (i === idx ? { ...b, type: 'paragraph' as NoteBlockType, isChecked: false } : b));
        setBlocks(next);
        scheduleSave(title, next);
        return;
      }
      const before = block.text.slice(0, caret);
      const after = block.text.slice(caret);
      const inserted: NoteBlock = {
        uid: nextBlockUid(),
        type: block.type,
        text: after,
        isChecked: false,
      };
      const next = [
        ...blocks.slice(0, idx),
        { ...block, text: before },
        inserted,
        ...blocks.slice(idx + 1),
      ];
      setBlocks(next);
      setActiveBlockIndex(idx + 1);
      scheduleSave(title, next);
      focusBlock(inserted.uid, 0);
      return;
    }

    if (e.key === 'Backspace' && caret === 0 && (el.selectionEnd ?? 0) === 0) {
      if (block.type !== 'paragraph') {
        e.preventDefault();
        const next = blocks.map((b, i) => (i === idx ? { ...b, type: 'paragraph' as NoteBlockType, isChecked: false } : b));
        setBlocks(next);
        scheduleSave(title, next);
        return;
      }
      if (idx > 0) {
        e.preventDefault();
        const prev = blocks[idx - 1];
        const mergedCaret = prev.text.length;
        const merged = { ...prev, text: prev.text + block.text };
        const next = [...blocks.slice(0, idx - 1), merged, ...blocks.slice(idx + 1)];
        setBlocks(next);
        setActiveBlockIndex(idx - 1);
        scheduleSave(title, next);
        focusBlock(merged.uid, mergedCaret);
      }
      return;
    }

    if (e.key === 'ArrowUp' && idx > 0) {
      e.preventDefault();
      setActiveBlockIndex(idx - 1);
      focusBlock(blocks[idx - 1].uid);
    } else if (e.key === 'ArrowDown' && idx < blocks.length - 1) {
      e.preventDefault();
      setActiveBlockIndex(idx + 1);
      focusBlock(blocks[idx + 1].uid);
    }
  };

  const activeBlock = blocks[Math.min(activeBlockIndex, blocks.length - 1)];

  return (
    <div ref={editorCardRef} className="editor-card" data-color={note.color || 'lavender'}>
      <div className="editor-topbar">
        <div className="editor-topbar-left">
          <button
            type="button"
            className="editor-icon-btn mobile-back-btn"
            onClick={onBackMobile}
            aria-label="Back"
          >
            <ArrowLeft size={18} />
          </button>
          <span className="editor-save-indicator">
            {dirty ? t.saving : t.saved}
          </span>
        </div>

        <div className="editor-topbar-right">
          <button
            type="button"
            className={`editor-icon-btn${showColors ? ' active' : ''}`}
            onClick={() => setShowColors((v) => !v)}
            title={t.color}
            aria-label={t.color}
          >
            <Palette size={17} />
          </button>

          <button
            type="button"
            className={`editor-icon-btn${note.is_pinned ? ' active' : ''}`}
            onClick={() => onTogglePin(note.id, !note.is_pinned)}
            title={note.is_pinned ? t.unpin : t.pin}
            aria-label={note.is_pinned ? t.unpin : t.pin}
          >
            {note.is_pinned ? <PinOff size={17} /> : <Pin size={17} />}
          </button>

          <button
            type="button"
            className={`editor-icon-btn${note.is_read_only ? ' active' : ''}`}
            onClick={() => onToggleLock(note.id, !note.is_read_only)}
            title={note.is_read_only ? t.unlock : t.lock}
            aria-label={note.is_read_only ? t.unlock : t.lock}
          >
            {note.is_read_only ? <Lock size={17} /> : <LockOpen size={17} />}
          </button>

          <button
            type="button"
            className="editor-icon-btn"
            onClick={() => onTrash(note.id)}
            title={t.moveToTrash}
            aria-label={t.moveToTrash}
          >
            <Trash2 size={17} />
          </button>
        </div>
      </div>

      {showColors && (
        <div className="color-palette-bar" role="radiogroup" aria-label={t.color}>
          {NOTE_COLOR_KEYS.map((key) => {
            const isSelected = (note.color || 'lavender') === key;
            return (
              <button
                key={key}
                type="button"
                className={`color-swatch${isSelected ? ' selected' : ''}`}
                data-swatch={key}
                title={t.colors[key]}
                aria-label={t.colors[key]}
                aria-checked={isSelected}
                role="radio"
                onClick={() => onChangeColor(note.id, key)}
              >
                {isSelected && <Check size={14} />}
              </button>
            );
          })}
        </div>
      )}

      {note.conflict_of_note_id && (
        <div className="editor-banner conflict">
          <AlertTriangle size={16} />
          <span>{t.conflictBanner}</span>
        </div>
      )}

      {note.is_read_only && (
        <div className="editor-banner">
          <Lock size={16} />
          <span>{t.readOnlyBanner}</span>
        </div>
      )}

      <div className="editor-body-scroll">
        <input
          className="editor-title-input"
          type="text"
          placeholder={t.titlePlaceholder}
          value={title}
          readOnly={note.is_read_only}
          onChange={(e) => {
            const next = e.target.value;
            setTitle(next);
            scheduleSave(next, blocks);
          }}
        />

        {blocks.map((block, idx) => (
          <div key={block.uid} className="block-row">
            {block.type === 'checkbox' && (
              <button
                type="button"
                className={`block-checkbox-btn${block.isChecked ? ' checked' : ''}`}
                disabled={note.is_read_only}
                onClick={() => toggleBlockCheck(idx)}
                aria-label="Toggle checkbox"
              >
                {block.isChecked && <Check size={14} strokeWidth={3} />}
              </button>
            )}

            {block.type === 'numbered' && (
              <span className="block-ordinal">{numberForIndex(blocks, idx)}.</span>
            )}

            {note.is_read_only ? (
              <div className={`block-readonly-text${block.isChecked ? ' checked' : ''}`}>
                <FormattedSegments text={block.text || '\u00A0'} />
              </div>
            ) : (
              <input
                ref={(el) => {
                  if (el) inputRefs.current.set(block.uid, el);
                  else inputRefs.current.delete(block.uid);
                }}
                type="text"
                className={`block-input${block.isChecked ? ' checked' : ''}`}
                value={block.text}
                placeholder={idx === 0 && blocks.length === 1 ? t.bodyPlaceholder : ''}
                onFocus={() => setActiveBlockIndex(idx)}
                onChange={(e) => updateBlockText(idx, e.target.value)}
                onKeyDown={(e) => handleBlockKeyDown(idx, e)}
              />
            )}
          </div>
        ))}
      </div>

      {!note.is_read_only && (
        <div className="editor-format-bar">
          <div className="format-btn-group">
            <button
              type="button"
              className="editor-icon-btn"
              onMouseDown={(e) => e.preventDefault()}
              onClick={applyBoldToActive}
              title={t.bold}
              aria-label={t.bold}
            >
              <Bold size={16} />
            </button>
            <button
              type="button"
              className={`editor-icon-btn${activeBlock?.type === 'checkbox' ? ' active' : ''}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setActiveBlockType('checkbox')}
              title={t.checklist}
              aria-label={t.checklist}
            >
              <CheckSquare size={16} />
            </button>
            <button
              type="button"
              className={`editor-icon-btn${activeBlock?.type === 'numbered' ? ' active' : ''}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setActiveBlockType('numbered')}
              title={t.numberedList}
              aria-label={t.numberedList}
            >
              <ListOrdered size={16} />
            </button>
            <button
              type="button"
              className={`editor-icon-btn${activeBlock?.type === 'paragraph' ? ' active' : ''}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setActiveBlockType('paragraph')}
              title={t.plainLine}
              aria-label={t.plainLine}
            >
              <Type size={16} />
            </button>
          </div>
          <span className="editor-hints">{t.keyboardHints}</span>
        </div>
      )}
    </div>
  );
}
