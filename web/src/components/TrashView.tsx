import { useMemo } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { deriveDisplayTitle } from '../lib/noteFormatting';
import type { Translations } from '../lib/i18n';
import type { Note } from '../types';

interface TrashViewProps {
  notes: Note[];
  t: Translations;
  onRestore: (note: Note) => void;
  onPurge: (note: Note) => void;
}

export function TrashView({ notes, t, onRestore, onPurge }: TrashViewProps) {
  const trashed = useMemo(
    () =>
      notes
        .filter((n) => !!n.trashed_at && !n.purged_at)
        .sort((a, b) => (b.trashed_at ?? 0) - (a.trashed_at ?? 0)),
    [notes]
  );

  return (
    <div className="single-pane-view">
      <div className="single-pane-inner">
        <div className="view-header-row">
          <h1 className="pane-heading">{t.trashTitle}</h1>
        </div>

        {trashed.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-badge">
              <Trash2 size={30} />
            </div>
            <h3>{t.trashEmptyTitle}</h3>
            <p>{t.trashEmptyBody}</p>
          </div>
        ) : (
          <div className="trash-grid">
            {trashed.map((note) => (
              <div key={note.id} className="note-card" data-color={note.color || 'lavender'}>
                <h3 className="note-card-title">
                  {deriveDisplayTitle(note.title, note.body, t.untitled)}
                </h3>
                {note.body && (
                  <div className="note-card-preview">
                    {note.body.slice(0, 140)}
                  </div>
                )}
                <div className="trash-actions">
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => onRestore(note)}
                  >
                    <RotateCcw size={14} />
                    <span>{t.restore}</span>
                  </button>
                  <button
                    type="button"
                    className="danger-btn"
                    onClick={() => {
                      if (window.confirm(t.confirmDeleteForever)) {
                        onPurge(note);
                      }
                    }}
                  >
                    <Trash2 size={14} />
                    <span>{t.deleteForever}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
