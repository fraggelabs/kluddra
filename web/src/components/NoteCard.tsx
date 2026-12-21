import { useLayoutEffect, useRef, useState } from 'react';
import { CheckSquare, Lock, Pin, Square } from 'lucide-react';
import {
  deriveDisplayTitle,
  extractNotePreview,
  numberForIndex,
  parseInlineBold,
} from '../lib/noteFormatting';
import type { LocaleCode, Note } from '../types';

interface NoteCardProps {
  note: Note;
  selected: boolean;
  locale: LocaleCode;
  untitledLabel: string;
  onSelect: () => void;
}

function formatShortDate(ms: number, locale: LocaleCode): string {
  const d = new Date(ms);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString(locale === 'sv' ? 'sv-SE' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return d.toLocaleDateString(locale === 'sv' ? 'sv-SE' : 'en-US', {
    day: 'numeric',
    month: 'short',
  });
}

function BoldText({ text }: { text: string }) {
  const segs = parseInlineBold(text);
  return (
    <>
      {segs.map((s, i) =>
        s.bold ? <strong key={i}>{s.text}</strong> : <span key={i}>{s.text}</span>
      )}
    </>
  );
}

export function NoteCard({ note, selected, locale, untitledLabel, onSelect }: NoteCardProps) {
  const displayTitle = deriveDisplayTitle(note.title, note.body, untitledLabel);
  const { blocks, hasMoreBlocks } = extractNotePreview(note.title, note.body, 4);
  const previewRef = useRef<HTMLDivElement>(null);
  const [isVisuallyClipped, setIsVisuallyClipped] = useState(false);

  const lastBlockIsParagraph = blocks[blocks.length - 1]?.type === 'paragraph';

  useLayoutEffect(() => {
    const el = previewRef.current;
    if (!el || hasMoreBlocks) {
      setIsVisuallyClipped(false);
      return;
    }
    const containerClipped = el.scrollHeight > el.clientHeight + 2;
    const lastLineText = lastBlockIsParagraph
      ? el.querySelector<HTMLElement>('.preview-line:last-child > span:last-child')
      : null;
    const lastLineClipped = lastLineText
      ? lastLineText.scrollHeight > lastLineText.clientHeight + 2
      : false;
    setIsVisuallyClipped(containerClipped || lastLineClipped);
  }, [note.body, note.title, hasMoreBlocks, lastBlockIsParagraph]);

  const isTruncated = hasMoreBlocks || isVisuallyClipped;

  return (
    <button
      type="button"
      className={`note-card${selected ? ' selected' : ''}`}
      data-color={note.color || 'lavender'}
      onClick={onSelect}
    >
      <div className="note-card-header">
        <h3 className="note-card-title">{displayTitle}</h3>
        {(note.is_pinned || note.is_read_only) && (
          <div className="note-card-badges">
            {note.is_read_only && (
              <span className="card-badge-circle" aria-label="Read-only">
                <Lock size={13} />
              </span>
            )}
            {note.is_pinned && (
              <span className="card-badge-circle" aria-label="Pinned">
                <Pin size={13} />
              </span>
            )}
          </div>
        )}
      </div>

      {blocks.length > 0 && (
        <div
          ref={previewRef}
          className={`note-card-preview${isTruncated ? ' is-truncated' : ''}`}
        >
          {blocks.map((block, idx) => (
            <div
              key={block.uid}
              className={`preview-line preview-line-${block.type}${block.isChecked ? ' checked' : ''}`}
            >
              {block.type === 'checkbox' &&
                (block.isChecked ? <CheckSquare size={14} /> : <Square size={14} />)}
              {block.type === 'numbered' && (
                <span className="preview-ordinal">{numberForIndex(blocks, idx)}.</span>
              )}
              <span>
                <BoldText text={block.text} />
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="note-card-footer">
        <span>{formatShortDate(note.updated_at, locale)}</span>
      </div>
    </button>
  );
}
