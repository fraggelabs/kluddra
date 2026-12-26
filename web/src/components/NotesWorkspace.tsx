import { useMemo, useRef, type RefObject } from 'react';
import {
  FileText,
  LayoutGrid,
  List,
  Pin,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { deriveDisplayTitle, splitIntoMasonryColumns } from '../lib/noteFormatting';
import type { Translations } from '../lib/i18n';
import {
  NOTE_COLOR_KEYS,
  type LocaleCode,
  type Note,
  type NoteColorKey,
  type NoteSortMode,
} from '../types';
import { NoteCard } from './NoteCard';
import { NoteEditor } from './NoteEditor';

interface NotesWorkspaceProps {
  notes: Note[];
  selectedNoteId: string | null;
  searchQuery: string;
  sortMode: NoteSortMode;
  layoutMode: 'grid' | 'list';
  locale: LocaleCode;
  t: Translations;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onSearchChange: (q: string) => void;
  onSortChange: (m: NoteSortMode) => void;
  onLayoutChange: (l: 'grid' | 'list') => void;
  onSelectNote: (id: string | null) => void;
  onCreateNote: () => void;
  onSaveContent: (noteId: string, title: string, body: string) => void;
  onChangeColor: (noteId: string, color: NoteColorKey) => void;
  onTogglePin: (noteId: string, nextPinned: boolean) => void;
  onToggleLock: (noteId: string, nextLocked: boolean) => void;
  onTrashNote: (noteId: string) => void;
}

export function NotesWorkspace({
  notes,
  selectedNoteId,
  searchQuery,
  sortMode,
  layoutMode,
  locale,
  t,
  searchInputRef,
  onSearchChange,
  onSortChange,
  onLayoutChange,
  onSelectNote,
  onCreateNote,
  onSaveContent,
  onChangeColor,
  onTogglePin,
  onToggleLock,
  onTrashNote,
}: NotesWorkspaceProps) {
  // Keep the currently open note anchored in its original list position while editing in dual-pane
  // view so auto-saves never jump the card to #1 mid-typing; it moves to #1 as soon as you leave it.
  const sortAnchorRef = useRef<{ id: string; updatedAt: number; sortTitle: string } | null>(null);
  if (selectedNoteId === null) {
    sortAnchorRef.current = null;
  } else if (sortAnchorRef.current?.id !== selectedNoteId) {
    const opening = notes.find((n) => n.id === selectedNoteId);
    sortAnchorRef.current = opening
      ? {
          id: opening.id,
          updatedAt: opening.updated_at,
          sortTitle: deriveDisplayTitle(opening.title, opening.body, t.untitled),
        }
      : null;
  }
  const sortAnchor = sortAnchorRef.current;

  const activeNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = notes
      .filter((n) => !n.trashed_at && !n.purged_at)
      .filter((n) => {
        if (!q) return true;
        return n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q);
      });

    const colorRank = (c: string) => {
      const idx = NOTE_COLOR_KEYS.indexOf(c as NoteColorKey);
      return idx === -1 ? 99 : idx;
    };
    const effectiveUpdatedAt = (n: Note) =>
      sortAnchor && n.id === sortAnchor.id ? sortAnchor.updatedAt : n.updated_at;
    const effectiveSortTitle = (n: Note) =>
      sortAnchor && n.id === sortAnchor.id
        ? sortAnchor.sortTitle
        : deriveDisplayTitle(n.title, n.body, t.untitled);

    return filtered.sort((a, b) => {
      switch (sortMode) {
        case 'created_desc':
          return b.created_at - a.created_at;
        case 'title_asc':
          return effectiveSortTitle(a).localeCompare(
            effectiveSortTitle(b),
            locale === 'sv' ? 'sv' : 'en'
          );
        case 'color': {
          const diff = colorRank(a.color) - colorRank(b.color);
          return diff !== 0 ? diff : effectiveUpdatedAt(b) - effectiveUpdatedAt(a);
        }
        case 'updated_desc':
        default:
          return effectiveUpdatedAt(b) - effectiveUpdatedAt(a);
      }
    });
  }, [notes, searchQuery, sortMode, locale, t.untitled, sortAnchor]);

  const pinnedNotes = useMemo(() => activeNotes.filter((n) => n.is_pinned), [activeNotes]);
  const unpinnedNotes = useMemo(() => activeNotes.filter((n) => !n.is_pinned), [activeNotes]);

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId && !n.trashed_at && !n.purged_at) ?? null,
    [notes, selectedNoteId]
  );

  const pinnedColumns = useMemo(
    () => splitIntoMasonryColumns(pinnedNotes, t.untitled),
    [pinnedNotes, t.untitled]
  );
  const unpinnedColumns = useMemo(
    () => splitIntoMasonryColumns(unpinnedNotes, t.untitled),
    [unpinnedNotes, t.untitled]
  );

  const renderCard = (note: Note) => (
    <NoteCard
      key={note.id}
      note={note}
      selected={note.id === selectedNote?.id}
      locale={locale}
      untitledLabel={t.untitled}
      onSelect={() => onSelectNote(note.id)}
    />
  );

  const renderNoteCollection = (items: Note[], columns: [Note[], Note[]]) => {
    if (layoutMode === 'list') {
      return <div className="notes-list">{items.map(renderCard)}</div>;
    }
    return (
      <div className="notes-masonry">
        <div className="notes-masonry-col">{columns[0].map(renderCard)}</div>
        <div className="notes-masonry-col">{columns[1].map(renderCard)}</div>
      </div>
    );
  };

  return (
    <div className={`notes-workspace${selectedNote ? ' has-selection' : ''}`}>
      <section className="notes-list-pane" aria-label={t.navNotes}>
        <div className="pane-toolbar">
          <div className="pane-toolbar-top">
            <h1 className="pane-heading">{t.navNotes}</h1>
            <div className="toolbar-controls">
              <select
                className="sort-select"
                value={sortMode}
                aria-label="Sort notes"
                onChange={(e) => onSortChange(e.target.value as NoteSortMode)}
              >
                <option value="updated_desc">{t.sortUpdated}</option>
                <option value="created_desc">{t.sortCreated}</option>
                <option value="title_asc">{t.sortTitle}</option>
                <option value="color">{t.sortColor}</option>
              </select>

              <button
                type="button"
                className="icon-chip-btn"
                onClick={() => onLayoutChange(layoutMode === 'grid' ? 'list' : 'grid')}
                title={layoutMode === 'grid' ? t.viewList : t.viewGrid}
                aria-label={layoutMode === 'grid' ? t.viewList : t.viewGrid}
              >
                {layoutMode === 'grid' ? <List size={16} /> : <LayoutGrid size={16} />}
              </button>

              <button
                type="button"
                className="icon-chip-btn active"
                onClick={onCreateNote}
                title={t.newNote}
                aria-label={t.newNote}
              >
                <Plus size={17} />
              </button>
            </div>
          </div>

          <div className="search-box">
            <Search size={16} className="search-box-icon" />
            <input
              ref={searchInputRef}
              className="search-input"
              type="text"
              placeholder={t.searchPlaceholder}
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>

        <div className="notes-scroll">
          {activeNotes.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-badge">
                <FileText size={30} />
              </div>
              <h3>{searchQuery ? t.emptySearchTitle : t.emptyNotesTitle}</h3>
              <p>{searchQuery ? t.emptySearchBody : t.emptyNotesBody}</p>
            </div>
          ) : (
            <>
              {pinnedNotes.length > 0 && (
                <div className="pinned-tray">
                  <div className="section-header">
                    <Pin size={14} className="section-header-pin" />
                    <span>{t.pinned}</span>
                    <span className="section-count-pill">{pinnedNotes.length}</span>
                  </div>
                  {renderNoteCollection(pinnedNotes, pinnedColumns)}
                </div>
              )}

              {unpinnedNotes.length > 0 && (
                <div>
                  {pinnedNotes.length > 0 && (
                    <div className="section-header">
                      <span>{t.notes}</span>
                    </div>
                  )}
                  {renderNoteCollection(unpinnedNotes, unpinnedColumns)}
                </div>
              )}
            </>
          )}
        </div>
      </section>

      <section className="editor-pane" aria-label="Note editor">
        {selectedNote ? (
          <NoteEditor
            note={selectedNote}
            t={t}
            onSaveContent={onSaveContent}
            onChangeColor={onChangeColor}
            onTogglePin={onTogglePin}
            onToggleLock={onToggleLock}
            onTrash={onTrashNote}
            onBackMobile={() => onSelectNote(null)}
          />
        ) : (
          <div className="empty-state">
            <div className="empty-state-badge">
              <FileText size={30} />
            </div>
            <h3>{t.selectNotePromptTitle}</h3>
            <p>{t.selectNotePromptBody}</p>
          </div>
        )}
      </section>
    </div>
  );
}
