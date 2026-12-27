import { apiClient, ApiError } from './api';
import {
  advanceOutboxBaseVersion,
  clearAllLocalData,
  getOutboxMutations,
  getPendingEntityIds,
  getSyncMeta,
  putNotes,
  putShoppingItems,
  removeOutboxMutations,
  saveSyncMeta,
  updateNoteSyncMetaOnly,
  updateShoppingSyncMetaOnly,
} from './db';
import type { Note, ShoppingItem, SyncMeta } from '../types';

export interface SyncRunOutcome {
  ok: boolean;
  offline: boolean;
  authExpired: boolean;
  conflictCopiesCreated: number;
  pendingCount: number;
  meta: SyncMeta;
  errorMessage?: string;
}

let activeSync: Promise<SyncRunOutcome> | null = null;

/**
 * Offline-first Push + Pull delta sync engine mirroring Kluddra Android's SyncEngine.kt.
 * 1) Pushes all queued IndexedDB outbox mutations in batches of <= 100.
 * 2) Applies authoritative server states & any conflict copies locally.
 * 3) Pulls paginated deltas since last_seq until has_more == false.
 */
export function runSyncNow(): Promise<SyncRunOutcome> {
  if (activeSync) return activeSync;
  activeSync = executeSync().finally(() => {
    activeSync = null;
  });
  return activeSync;
}

async function executeSync(): Promise<SyncRunOutcome> {
  let meta = await getSyncMeta();
  const initialOutbox = await getOutboxMutations();

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      offline: true,
      authExpired: false,
      conflictCopiesCreated: 0,
      pendingCount: initialOutbox.length,
      meta,
    };
  }

  let conflictCopiesCreated = 0;

  try {
    // 1. Push queued local mutations first
    let queue = initialOutbox;
    while (queue.length > 0) {
      const batch = queue.slice(0, 100);
      const pushRes = await apiClient.syncPush(batch);

      // Detect server reset / switched instance
      if (meta.instance_id && pushRes.instance_id && meta.instance_id !== pushRes.instance_id) {
        await clearAllLocalData();
        meta = await getSyncMeta();
      }

      const doneIds: string[] = [];
      for (const r of pushRes.results) {
        if (
          r.status === 'applied' ||
          r.status === 'duplicate' ||
          r.status === 'conflict_copy_created' ||
          r.status === 'rejected'
        ) {
          doneIds.push(r.mutation_id);
        }
      }
      await removeOutboxMutations(doneIds);

      const updatedNotes: Note[] = [];
      const updatedShopping: ShoppingItem[] = [];

      for (const r of pushRes.results) {
        if (r.status === 'applied' || r.status === 'duplicate' || r.status === 'conflict_copy_created') {
          if (r.note) {
            const hasMoreLocal = await advanceOutboxBaseVersion('note', r.note.id, r.note.version);
            if (!hasMoreLocal) {
              updatedNotes.push(r.note);
            } else {
              await updateNoteSyncMetaOnly(r.note.id, r.note.version, r.note.server_seq);
            }
          }
          if (r.conflict_copy) {
            updatedNotes.push(r.conflict_copy);
            conflictCopiesCreated += 1;
          }
          if (r.shopping_item) {
            const hasMoreLocal = await advanceOutboxBaseVersion(
              'shopping_item',
              r.shopping_item.id,
              r.shopping_item.version
            );
            if (!hasMoreLocal) {
              updatedShopping.push(r.shopping_item);
            } else {
              await updateShoppingSyncMetaOnly(
                r.shopping_item.id,
                r.shopping_item.version,
                r.shopping_item.server_seq
              );
            }
          }
        }
      }

      if (updatedNotes.length > 0) await putNotes(updatedNotes);
      if (updatedShopping.length > 0) await putShoppingItems(updatedShopping);

      queue = await getOutboxMutations();
      if (doneIds.length === 0) break;
    }

    // 2. Pull server deltas in pages until caught up
    let sinceSeq = meta.last_seq;
    let hasMore = true;
    let serverVersion = meta.server_version;
    let instanceId = meta.instance_id;

    while (hasMore) {
      const ifNoneMatch =
        instanceId && serverVersion && sinceSeq > 0
          ? `W/"${instanceId}:${serverVersion}:${sinceSeq}"`
          : undefined;
      const pullRes = await apiClient.syncPull(sinceSeq, 200, ifNoneMatch);
      if (pullRes.notModified) {
        break;
      }
      const pull = pullRes.data;
      if (instanceId && pull.instance_id && instanceId !== pull.instance_id) {
        await clearAllLocalData();
        sinceSeq = 0;
        instanceId = pull.instance_id;
        continue;
      }
      instanceId = pull.instance_id || instanceId;
      if (pull.server_version) serverVersion = pull.server_version;

      const pendingNoteIds = await getPendingEntityIds('note');
      const pendingShoppingIds = await getPendingEntityIds('shopping_item');

      if (pull.notes.length > 0) {
        const safeNotes = pull.notes.filter((n) => !pendingNoteIds.has(n.id));
        if (safeNotes.length > 0) await putNotes(safeNotes);
      }
      if (pull.shopping_items.length > 0) {
        const safeItems = pull.shopping_items.filter((i) => !pendingShoppingIds.has(i.id));
        if (safeItems.length > 0) await putShoppingItems(safeItems);
      }

      let maxSeq = sinceSeq;
      for (const n of pull.notes) {
        if (n.server_seq > maxSeq) maxSeq = n.server_seq;
      }
      for (const s of pull.shopping_items) {
        if (s.server_seq > maxSeq) maxSeq = s.server_seq;
      }
      if (!pull.has_more && pull.current_seq > maxSeq) {
        maxSeq = pull.current_seq;
      }
      if (pull.has_more && maxSeq <= sinceSeq) {
        // Safety break against unexpected non-advancing pagination
        break;
      }
      sinceSeq = maxSeq;
      hasMore = pull.has_more;
    }

    const user = apiClient.getUser();
    meta = {
      key: 'singleton',
      last_seq: sinceSeq,
      instance_id: instanceId,
      server_version: serverVersion,
      username: user?.username ?? meta.username,
      last_synced_at: Date.now(),
    };
    await saveSyncMeta(meta);

    const remaining = await getOutboxMutations();
    return {
      ok: true,
      offline: false,
      authExpired: false,
      conflictCopiesCreated,
      pendingCount: remaining.length,
      meta,
    };
  } catch (err) {
    const remaining = await getOutboxMutations();
    if (err instanceof ApiError && err.status === 401) {
      return {
        ok: false,
        offline: false,
        authExpired: true,
        conflictCopiesCreated,
        pendingCount: remaining.length,
        meta,
        errorMessage: err.message,
      };
    }
    const isNetwork = err instanceof TypeError || (typeof navigator !== 'undefined' && !navigator.onLine);
    return {
      ok: false,
      offline: isNetwork,
      authExpired: false,
      conflictCopiesCreated,
      pendingCount: remaining.length,
      meta,
      errorMessage: err instanceof Error ? err.message : 'Sync failed',
    };
  }
}
