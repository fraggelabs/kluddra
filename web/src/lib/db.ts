import type { Note, OutboxMutation, ShoppingItem, SyncMeta } from '../types';

const DB_NAME = 'kluddra_web_db';
const DB_VERSION = 1;

const STORE_NOTES = 'notes';
const STORE_SHOPPING = 'shopping_items';
const STORE_OUTBOX = 'outbox';
const STORE_META = 'sync_meta';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NOTES)) {
        db.createObjectStore(STORE_NOTES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SHOPPING)) {
        db.createObjectStore(STORE_SHOPPING, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
        const outbox = db.createObjectStore(STORE_OUTBOX, { keyPath: 'mutation_id' });
        outbox.createIndex('by_created', 'created_at', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

export const defaultSyncMeta = (): SyncMeta => ({
  key: 'singleton',
  last_seq: 0,
  instance_id: null,
  server_version: null,
  username: null,
  last_synced_at: null,
});

export async function getAllNotes(): Promise<Note[]> {
  const db = await openDB();
  const tx = db.transaction(STORE_NOTES, 'readonly');
  const all = await reqToPromise(tx.objectStore(STORE_NOTES).getAll());
  return (all as Note[]).filter((n) => !n.purged_at);
}

export async function getNoteById(id: string): Promise<Note | undefined> {
  const db = await openDB();
  const tx = db.transaction(STORE_NOTES, 'readonly');
  const note = (await reqToPromise(tx.objectStore(STORE_NOTES).get(id))) as Note | undefined;
  return note && !note.purged_at ? note : undefined;
}

export async function putNotes(notes: Note[]): Promise<void> {
  if (notes.length === 0) return;
  const db = await openDB();
  const tx = db.transaction(STORE_NOTES, 'readwrite');
  const store = tx.objectStore(STORE_NOTES);
  for (const note of notes) {
    if (note.purged_at) {
      store.delete(note.id);
    } else {
      store.put(note);
    }
  }
  await txDone(tx);
}

export async function deleteNoteLocal(id: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_NOTES, 'readwrite');
  tx.objectStore(STORE_NOTES).delete(id);
  await txDone(tx);
}

export async function getAllShoppingItems(): Promise<ShoppingItem[]> {
  const db = await openDB();
  const tx = db.transaction(STORE_SHOPPING, 'readonly');
  const all = await reqToPromise(tx.objectStore(STORE_SHOPPING).getAll());
  return (all as ShoppingItem[]).filter((i) => !i.deleted_at);
}

export async function putShoppingItems(items: ShoppingItem[]): Promise<void> {
  if (items.length === 0) return;
  const db = await openDB();
  const tx = db.transaction(STORE_SHOPPING, 'readwrite');
  const store = tx.objectStore(STORE_SHOPPING);
  for (const item of items) {
    if (item.deleted_at) {
      store.delete(item.id);
    } else {
      store.put(item);
    }
  }
  await txDone(tx);
}

export async function deleteShoppingItemLocal(id: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_SHOPPING, 'readwrite');
  tx.objectStore(STORE_SHOPPING).delete(id);
  await txDone(tx);
}

export async function enqueueMutation(mut: OutboxMutation): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_OUTBOX, 'readwrite');
  tx.objectStore(STORE_OUTBOX).put(mut);
  await txDone(tx);
}

/**
 * Atomically replaces any superseded pending outbox mutation for the same (entity, entity_id, op)
 * so rapid typing/toggling never queues duplicate stale-base_version mutations.
 */
export async function enqueueMutationSuperseding(mut: OutboxMutation): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_OUTBOX, 'readwrite');
  const store = tx.objectStore(STORE_OUTBOX);
  const all = (await reqToPromise(store.getAll())) as OutboxMutation[];
  for (const existing of all) {
    if (
      existing.entity === mut.entity &&
      existing.entity_id === mut.entity_id &&
      existing.op === mut.op
    ) {
      store.delete(existing.mutation_id);
    }
  }
  store.put(mut);
  await txDone(tx);
}

export async function getPendingEntityIds(entity: 'note' | 'shopping_item'): Promise<Set<string>> {
  const db = await openDB();
  const tx = db.transaction(STORE_OUTBOX, 'readonly');
  const all = (await reqToPromise(tx.objectStore(STORE_OUTBOX).getAll())) as OutboxMutation[];
  const ids = new Set<string>();
  for (const m of all) {
    if (m.entity === entity) ids.add(m.entity_id);
  }
  return ids;
}

export async function getOutboxMutations(): Promise<OutboxMutation[]> {
  const db = await openDB();
  const tx = db.transaction(STORE_OUTBOX, 'readonly');
  const all = (await reqToPromise(tx.objectStore(STORE_OUTBOX).getAll())) as OutboxMutation[];
  return all.sort((a, b) => a.created_at - b.created_at);
}

export async function removeOutboxMutations(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await openDB();
  const tx = db.transaction(STORE_OUTBOX, 'readwrite');
  const store = tx.objectStore(STORE_OUTBOX);
  for (const id of ids) {
    store.delete(id);
  }
  await txDone(tx);
}

export async function advanceOutboxBaseVersion(
  entity: 'note' | 'shopping_item',
  entityId: string,
  newVersion: number
): Promise<boolean> {
  const db = await openDB();
  const tx = db.transaction(STORE_OUTBOX, 'readwrite');
  const store = tx.objectStore(STORE_OUTBOX);
  const all = (await reqToPromise(store.getAll())) as OutboxMutation[];
  let hasRemaining = false;
  for (const mut of all) {
    if (mut.entity === entity && mut.entity_id === entityId) {
      hasRemaining = true;
      if (mut.base_version < newVersion) {
        store.put({ ...mut, base_version: newVersion });
      }
    }
  }
  await txDone(tx);
  return hasRemaining;
}

export async function updateNoteSyncMetaOnly(id: string, version: number, serverSeq: number): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_NOTES, 'readwrite');
  const store = tx.objectStore(STORE_NOTES);
  const existing = (await reqToPromise(store.get(id))) as Note | undefined;
  if (existing) {
    store.put({ ...existing, version, server_seq: serverSeq });
  }
  await txDone(tx);
}

export async function updateShoppingSyncMetaOnly(id: string, version: number, serverSeq: number): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_SHOPPING, 'readwrite');
  const store = tx.objectStore(STORE_SHOPPING);
  const existing = (await reqToPromise(store.get(id))) as ShoppingItem | undefined;
  if (existing) {
    store.put({ ...existing, version, server_seq: serverSeq });
  }
  await txDone(tx);
}

export async function getSyncMeta(): Promise<SyncMeta> {
  const db = await openDB();
  const tx = db.transaction(STORE_META, 'readonly');
  const row = await reqToPromise(tx.objectStore(STORE_META).get('singleton'));
  return (row as SyncMeta | undefined) ?? defaultSyncMeta();
}

export async function saveSyncMeta(meta: SyncMeta): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_META, 'readwrite');
  tx.objectStore(STORE_META).put({ ...meta, key: 'singleton' });
  await txDone(tx);
}

export async function clearAllLocalData(): Promise<void> {
  const db = await openDB();
  const tx = db.transaction([STORE_NOTES, STORE_SHOPPING, STORE_OUTBOX, STORE_META], 'readwrite');
  tx.objectStore(STORE_NOTES).clear();
  tx.objectStore(STORE_SHOPPING).clear();
  tx.objectStore(STORE_OUTBOX).clear();
  tx.objectStore(STORE_META).clear();
  await txDone(tx);
}
