import { useMemo, useState, type FormEvent } from 'react';
import { Check, GripVertical, Plus, Trash2, X } from 'lucide-react';
import { sortOrderBetween } from '../lib/sortOrder';
import type { Translations } from '../lib/i18n';
import type { ShoppingItem } from '../types';

interface ShoppingViewProps {
  items: ShoppingItem[];
  t: Translations;
  onAddItem: (text: string, sortOrder: string) => void;
  onToggleItem: (item: ShoppingItem) => void;
  onReorderItem: (item: ShoppingItem, newSortOrder: string) => void;
  onDeleteItem: (item: ShoppingItem) => void;
  onClearChecked: (checkedItems: ShoppingItem[]) => void;
  onClearAll: (allItems: ShoppingItem[]) => void;
}

export function ShoppingView({
  items,
  t,
  onAddItem,
  onToggleItem,
  onReorderItem,
  onDeleteItem,
  onClearChecked,
  onClearAll,
}: ShoppingViewProps) {
  const [newText, setNewText] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const activeItems = useMemo(
    () => items.filter((i) => !i.deleted_at),
    [items]
  );

  const unchecked = useMemo(
    () =>
      activeItems
        .filter((i) => !i.is_checked)
        .sort((a, b) =>
          a.sort_order < b.sort_order ? -1 : a.sort_order > b.sort_order ? 1 : a.id.localeCompare(b.id)
        ),
    [activeItems]
  );

  const checked = useMemo(
    () =>
      activeItems
        .filter((i) => i.is_checked)
        .sort((a, b) => b.updated_at - a.updated_at),
    [activeItems]
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newText.trim();
    if (!cleaned) return;
    const firstOrder = unchecked.length > 0 ? unchecked[0].sort_order : null;
    const nextOrder = sortOrderBetween(null, firstOrder);
    onAddItem(cleaned, nextOrder);
    setNewText('');
  };

  const handleDropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) {
      setDragId(null);
      setDragOverId(null);
      return;
    }
    const fromIdx = unchecked.findIndex((i) => i.id === dragId);
    const toIdx = unchecked.findIndex((i) => i.id === targetId);
    if (fromIdx === -1 || toIdx === -1) {
      setDragId(null);
      setDragOverId(null);
      return;
    }

    const dragged = unchecked[fromIdx];
    const withoutDragged = unchecked.filter((i) => i.id !== dragId);
    const insertIdx = fromIdx < toIdx ? toIdx : toIdx;
    const before = insertIdx > 0 ? withoutDragged[insertIdx - 1]?.sort_order : null;
    const after = insertIdx < withoutDragged.length ? withoutDragged[insertIdx]?.sort_order : null;
    const nextOrder = sortOrderBetween(before, after);
    onReorderItem(dragged, nextOrder);
    setDragId(null);
    setDragOverId(null);
  };

  return (
    <div className="single-pane-view">
      <div className="single-pane-inner">
        <div className="view-header-row">
          <div>
            <h1 className="pane-heading">{t.shoppingTitle}</h1>
            <p className="view-subtitle">
              {unchecked.length > 0 ? t.shoppingLeft(unchecked.length) : t.shoppingAllDone}
            </p>
          </div>

          {activeItems.length > 0 && (
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                if (window.confirm(t.confirmClearAll)) {
                  onClearAll(activeItems);
                }
              }}
            >
              <Trash2 size={15} />
              <span>{t.clearAll}</span>
            </button>
          )}
        </div>

        <div className="shopping-list-stack">
          {/* Elevated Inline Add Shopping Pill pinned at top (matches Kluddra Android!) */}
          <form className="inline-add-pill" onSubmit={handleSubmit}>
            <button type="submit" className="inline-add-badge" aria-label={t.addItemPlaceholder}>
              <Plus size={18} />
            </button>
            <input
              className="inline-add-input"
              type="text"
              placeholder={t.addItemPlaceholder}
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
            />
          </form>

          {unchecked.map((item) => (
            <div
              key={item.id}
              className={`shopping-row${dragOverId === item.id ? ' drag-over' : ''}`}
              draggable
              onDragStart={() => setDragId(item.id)}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverId !== item.id) setDragOverId(item.id);
              }}
              onDragLeave={() => {
                if (dragOverId === item.id) setDragOverId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                handleDropOn(item.id);
              }}
              onDragEnd={() => {
                setDragId(null);
                setDragOverId(null);
              }}
            >
              <span className="shopping-drag-handle" aria-hidden="true">
                <GripVertical size={17} />
              </span>

              <button
                type="button"
                className="shopping-check-btn"
                onClick={() => onToggleItem(item)}
                aria-label={`Check ${item.text}`}
              />

              <span className="shopping-item-text">{item.text}</span>

              <button
                type="button"
                className="shopping-delete-btn"
                onClick={() => onDeleteItem(item)}
                aria-label={`Delete ${item.text}`}
              >
                <X size={16} />
              </button>
            </div>
          ))}
        </div>

        {checked.length > 0 && (
          <>
            <div className="checked-section-bar">
              <span className="section-header">{t.checkedHeader(checked.length)}</span>
              <button
                type="button"
                className="danger-btn"
                onClick={() => onClearChecked(checked)}
              >
                <Trash2 size={15} />
                <span>{t.clearChecked}</span>
              </button>
            </div>

            <div className="shopping-list-stack">
              {checked.map((item) => (
                <div key={item.id} className="shopping-row checked">
                  <button
                    type="button"
                    className="shopping-check-btn"
                    onClick={() => onToggleItem(item)}
                    aria-label={`Uncheck ${item.text}`}
                  >
                    <Check size={16} strokeWidth={3} />
                  </button>
                  <span className="shopping-item-text">{item.text}</span>
                  <button
                    type="button"
                    className="shopping-delete-btn"
                    onClick={() => onDeleteItem(item)}
                    aria-label={`Delete ${item.text}`}
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
