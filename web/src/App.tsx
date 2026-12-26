import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cloud,
  CloudOff,
  FileText,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  ShoppingBag,
  Sun,
  Trash2,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { NotesWorkspace } from './components/NotesWorkspace';
import { SettingsView } from './components/SettingsView';
import { ShoppingView } from './components/ShoppingView';
import { TrashView } from './components/TrashView';
import { apiClient, ApiError } from './lib/api';
import {
  clearAllLocalData,
  defaultSyncMeta,
  deleteNoteLocal,
  deleteShoppingItemLocal,
  enqueueMutation,
  enqueueMutationSuperseding,
  getAllNotes,
  getAllShoppingItems,
  getNoteById,
  getOutboxMutations,
  getSyncMeta,
  putNotes,
  putShoppingItems,
  saveSyncMeta,
} from './lib/db';
import { detectDefaultLocale, getTranslations } from './lib/i18n';
import { pickSmartAutoColor } from './lib/noteFormatting';
import { runSyncNow } from './lib/syncEngine';
import { newUUIDv7 } from './lib/uuidv7';
import type {
  AuthTokensResponse,
  LocaleCode,
  Note,
  NoteColorKey,
  NoteSortMode,
  ServerInfo,
  ShoppingItem,
  SyncMeta,
  SyncStateKind,
  ThemePreference,
} from './types';

type NavTab = 'notes' | 'shopping' | 'trash' | 'settings';

interface ToastState {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function getInitialTheme(): ThemePreference {
  const saved = localStorage.getItem('kluddra_theme');
  if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  return 'system';
}

function resolveEffectiveTheme(pref: ThemePreference): 'light' | 'dark' {
  if (pref === 'light' || pref === 'dark') return pref;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function App() {
  const [booting, setBooting] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [username, setUsername] = useState('');
  const [serverInfo, setServerInfo] = useState<ServerInfo>({
    api_version: '1',
    server_version: '',
    instance_id: '',
    setup_required: false,
  });

  const [tab, setTab] = useState<NavTab>('notes');
  const [notes, setNotes] = useState<Note[]>([]);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([]);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<NoteSortMode>('updated_desc');
  const [layoutMode, setLayoutMode] = useState<'grid' | 'list'>('grid');

  const [syncMeta, setSyncMeta] = useState<SyncMeta>(defaultSyncMeta);
  const [syncState, setSyncState] = useState<SyncStateKind>('idle');
  const [pendingCount, setPendingCount] = useState(0);

  const [themePref, setThemePref] = useState<ThemePreference>(getInitialTheme);
  const [effectiveTheme, setEffectiveTheme] = useState<'light' | 'dark'>(() =>
    resolveEffectiveTheme(getInitialTheme())
  );
  const [locale, setLocale] = useState<LocaleCode>(detectDefaultLocale);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const t = useMemo(() => getTranslations(locale), [locale]);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const notesRef = useRef<Note[]>(notes);
  notesRef.current = notes;

  const showToast = useCallback((message: string, actionLabel?: string, onAction?: () => void) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ message, actionLabel, onAction });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 5000);
  }, []);

  // Apply theme attribute to document root
  useEffect(() => {
    const update = () => {
      const resolved = resolveEffectiveTheme(themePref);
      setEffectiveTheme(resolved);
      document.documentElement.setAttribute('data-theme', resolved);
    };
    update();
    localStorage.setItem('kluddra_theme', themePref);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [themePref]);

  useEffect(() => {
    localStorage.setItem('kluddra_locale', locale);
    document.documentElement.lang = locale;
  }, [locale]);

  // Capture Windows 11 / Edge / Chrome PWA install prompt
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const reloadLocalFromDB = useCallback(async () => {
    const [n, s, meta, outbox] = await Promise.all([
      getAllNotes(),
      getAllShoppingItems(),
      getSyncMeta(),
      getOutboxMutations(),
    ]);
    setNotes(n);
    setShoppingItems(s);
    setSyncMeta(meta);
    setPendingCount(outbox.length);
  }, []);

  const triggerSync = useCallback(async () => {
    setSyncState('syncing');
    const outcome = await runSyncNow();
    await reloadLocalFromDB();
    setPendingCount(outcome.pendingCount);
    setSyncMeta(outcome.meta);

    if (outcome.authExpired) {
      apiClient.clearMemorySession();
      setAuthenticated(false);
      setSyncState('idle');
      return;
    }
    if (outcome.offline) {
      setSyncState('offline');
      return;
    }
    if (!outcome.ok) {
      setSyncState('error');
      return;
    }
    setSyncState('synced');
  }, [reloadLocalFromDB]);

  const scheduleSync = useCallback(
    (delayMs = 500) => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
      syncTimerRef.current = window.setTimeout(() => {
        syncTimerRef.current = null;
        void triggerSync();
      }, delayMs);
    },
    [triggerSync]
  );

  // Initial bootstrap: load IndexedDB cache, attempt silent HttpOnly cookie refresh
  useEffect(() => {
    let cancelled = false;
    apiClient.setSessionExpiredHandler(() => {
      setAuthenticated(false);
    });

    (async () => {
      await reloadLocalFromDB();
      const cachedMeta = await getSyncMeta();

      try {
        const info = await apiClient.getServerInfo();
        if (!cancelled) setServerInfo(info);
      } catch {
        // Possibly offline; handled below
      }

      try {
        const authResp = await apiClient.refreshSession();
        if (cancelled) return;
        setUsername(authResp.user.username);
        setAuthenticated(true);
        setBooting(false);
        await triggerSync();
      } catch (err) {
        if (cancelled) return;
        const isAuthRejection = err instanceof ApiError && (err.status === 401 || err.status === 403);
        if (!isAuthRejection && cachedMeta.username) {
          // Server temporarily unreachable / offline — open cached workspace seamlessly!
          setUsername(cachedMeta.username);
          setAuthenticated(true);
          setSyncState('offline');
        } else {
          setAuthenticated(false);
        }
        setBooting(false);
      }
    })();

    return () => {
      cancelled = true;
      apiClient.setSessionExpiredHandler(null);
    };
  }, [reloadLocalFromDB, triggerSync]);

  // Auto-sync on online event, window focus, and periodic 30s interval when visible
  useEffect(() => {
    if (!authenticated) return;
    const onOnline = () => void triggerSync();
    const onFocus = () => {
      if (document.visibilityState === 'visible') void triggerSync();
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('focus', onFocus);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void triggerSync();
      }
    }, 30000);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('focus', onFocus);
      window.clearInterval(interval);
    };
  }, [authenticated, triggerSync]);

  // Note creation helper with smart auto-color avoiding neighboring cards & similar hue families
  const handleCreateNote = useCallback(() => {
    const now = Date.now();
    const active = notesRef.current
      .filter((n) => !n.trashed_at && !n.purged_at)
      .sort((a, b) => b.updated_at - a.updated_at);
    const unpinned = active.filter((n) => !n.is_pinned);
    const neighborColors = (unpinned.length > 0 ? unpinned : active)
      .slice(0, 8)
      .map((n) => n.color || 'lavender');
    const lastAuto = localStorage.getItem('kluddra_last_auto_color');
    const smartColor = pickSmartAutoColor(neighborColors, lastAuto);
    localStorage.setItem('kluddra_last_auto_color', smartColor);

    const draft: Note = {
      id: newUUIDv7(),
      title: '',
      body: '',
      color: smartColor,
      is_pinned: false,
      is_read_only: false,
      version: 0,
      server_seq: 0,
      created_at: now,
      updated_at: now,
      trashed_at: null,
      purged_at: null,
    };
    setNotes((prev) => [draft, ...prev]);
    setSelectedNoteId(draft.id);
    setTab('notes');
    void putNotes([draft]);
  }, []);

  // Desktop keyboard shortcuts (Ctrl+N, Ctrl+K)
  useEffect(() => {
    if (!authenticated) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setTab('notes');
        requestAnimationFrame(() => searchInputRef.current?.focus());
      } else if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleCreateNote();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authenticated, handleCreateNote]);

  const handleAuthenticated = async (resp: AuthTokensResponse) => {
    setUsername(resp.user.username);
    const meta = await getSyncMeta();
    await saveSyncMeta({ ...meta, username: resp.user.username });
    setAuthenticated(true);
    await triggerSync();
  };

  const handleSignOut = async () => {
    // Instant local clear + best-effort background server revoke (matches Android v1.0.1!)
    setAuthenticated(false);
    setNotes([]);
    setShoppingItems([]);
    setSelectedNoteId(null);
    setSyncMeta(defaultSyncMeta());
    setPendingCount(0);
    await clearAllLocalData();
    void apiClient.logout();
    try {
      const info = await apiClient.getServerInfo();
      setServerInfo(info);
    } catch {
      // ignore
    }
  };

  // ============================================================================
  // NOTE MUTATIONS (Offline-First Optimistic + Authoritative IndexedDB Version)
  // ============================================================================
  const handleSaveNoteContent = useCallback(
    async (noteId: string, title: string, body: string) => {
      const current = (await getNoteById(noteId)) ?? notesRef.current.find((n) => n.id === noteId);
      if (!current || current.is_read_only) return;
      if (current.title === title && current.body === body) return;
      const now = Date.now();
      const updated: Note = { ...current, title, body, updated_at: now, trashed_at: null };
      setNotes((prev) => prev.map((n) => (n.id === noteId ? updated : n)));
      await putNotes([updated]);

      if (title.trim() === '' && body.trim() === '') return;

      await enqueueMutationSuperseding({
        mutation_id: newUUIDv7(),
        entity: 'note',
        op: 'upsert',
        entity_id: updated.id,
        base_version: updated.version,
        payload: {
          title: updated.title,
          body: updated.body,
          color: updated.color,
          is_pinned: updated.is_pinned,
          is_read_only: updated.is_read_only,
          created_at: updated.created_at,
          updated_at: updated.updated_at,
        },
        created_at: now,
      });
      const outbox = await getOutboxMutations();
      setPendingCount(outbox.length);
      scheduleSync(1000);
    },
    [scheduleSync]
  );

  const handleChangeNoteColor = useCallback(
    async (noteId: string, color: NoteColorKey) => {
      const current = (await getNoteById(noteId)) ?? notesRef.current.find((n) => n.id === noteId);
      if (!current) return;
      const now = Date.now();
      const updated: Note = { ...current, color };
      setNotes((prev) => prev.map((n) => (n.id === noteId ? updated : n)));
      await putNotes([updated]);

      if (current.version === 0 && current.title.trim() === '' && current.body.trim() === '') return;

      await enqueueMutationSuperseding({
        mutation_id: newUUIDv7(),
        entity: 'note',
        op: 'set_color',
        entity_id: noteId,
        base_version: current.version,
        payload: { color },
        created_at: now,
      });
      const outbox = await getOutboxMutations();
      setPendingCount(outbox.length);
      scheduleSync(300);
    },
    [scheduleSync]
  );

  const handleToggleNotePin = useCallback(
    async (noteId: string, nextPinned: boolean) => {
      const current = (await getNoteById(noteId)) ?? notesRef.current.find((n) => n.id === noteId);
      if (!current) return;
      const now = Date.now();
      const updated: Note = { ...current, is_pinned: nextPinned };
      setNotes((prev) => prev.map((n) => (n.id === noteId ? updated : n)));
      await putNotes([updated]);

      if (current.version === 0 && current.title.trim() === '' && current.body.trim() === '') return;

      await enqueueMutationSuperseding({
        mutation_id: newUUIDv7(),
        entity: 'note',
        op: 'set_pin',
        entity_id: noteId,
        base_version: current.version,
        payload: { value: nextPinned },
        created_at: now,
      });
      const outbox = await getOutboxMutations();
      setPendingCount(outbox.length);
      scheduleSync(300);
    },
    [scheduleSync]
  );

  const handleToggleNoteLock = useCallback(
    async (noteId: string, nextLocked: boolean) => {
      const current = (await getNoteById(noteId)) ?? notesRef.current.find((n) => n.id === noteId);
      if (!current) return;
      const now = Date.now();
      const updated: Note = { ...current, is_read_only: nextLocked };
      setNotes((prev) => prev.map((n) => (n.id === noteId ? updated : n)));
      await putNotes([updated]);

      if (current.version === 0 && current.title.trim() === '' && current.body.trim() === '') return;

      await enqueueMutationSuperseding({
        mutation_id: newUUIDv7(),
        entity: 'note',
        op: 'set_lock',
        entity_id: noteId,
        base_version: current.version,
        payload: { value: nextLocked },
        created_at: now,
      });
      const outbox = await getOutboxMutations();
      setPendingCount(outbox.length);
      scheduleSync(300);
    },
    [scheduleSync]
  );

  const handleTrashNote = useCallback(
    async (noteId: string) => {
      const current = (await getNoteById(noteId)) ?? notesRef.current.find((n) => n.id === noteId);
      if (!current) return;
      const now = Date.now();

      // Unsynced empty draft -> just remove locally
      if (current.version === 0 && current.title.trim() === '' && current.body.trim() === '') {
        setNotes((prev) => prev.filter((n) => n.id !== noteId));
        if (selectedNoteId === noteId) setSelectedNoteId(null);
        await deleteNoteLocal(noteId);
        return;
      }

      const updated: Note = { ...current, is_pinned: false, trashed_at: now };
      setNotes((prev) => prev.map((n) => (n.id === noteId ? updated : n)));
      if (selectedNoteId === noteId) setSelectedNoteId(null);
      await putNotes([updated]);

      await enqueueMutation({
        mutation_id: newUUIDv7(),
        entity: 'note',
        op: 'trash',
        entity_id: noteId,
        base_version: current.version,
        payload: {},
        created_at: now,
      });
      const outbox = await getOutboxMutations();
      setPendingCount(outbox.length);
      scheduleSync(300);
    },
    [selectedNoteId, scheduleSync]
  );

  const handleRestoreNote = useCallback(
    async (note: Note) => {
      const now = Date.now();
      const restored: Note = { ...note, trashed_at: null };
      setNotes((prev) => prev.map((n) => (n.id === note.id ? restored : n)));
      await putNotes([restored]);
      await enqueueMutation({
        mutation_id: newUUIDv7(),
        entity: 'note',
        op: 'restore',
        entity_id: note.id,
        base_version: note.version,
        payload: {},
        created_at: now,
      });
      setPendingCount((c) => c + 1);
      scheduleSync(300);
    },
    [scheduleSync]
  );

  const handlePurgeNote = useCallback(
    async (note: Note) => {
      const now = Date.now();
      setNotes((prev) => prev.filter((n) => n.id !== note.id));
      await deleteNoteLocal(note.id);
      await enqueueMutation({
        mutation_id: newUUIDv7(),
        entity: 'note',
        op: 'purge',
        entity_id: note.id,
        base_version: note.version,
        payload: {},
        created_at: now,
      });
      setPendingCount((c) => c + 1);
      scheduleSync(300);
    },
    [scheduleSync]
  );

  // ============================================================================
  // SHOPPING LIST MUTATIONS
  // ============================================================================
  const handleAddShoppingItem = useCallback(
    async (text: string, sortOrder: string) => {
      const now = Date.now();
      const item: ShoppingItem = {
        id: newUUIDv7(),
        text,
        is_checked: false,
        sort_order: sortOrder,
        version: 0,
        server_seq: 0,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      setShoppingItems((prev) => [...prev, item]);
      await putShoppingItems([item]);
      await enqueueMutation({
        mutation_id: newUUIDv7(),
        entity: 'shopping_item',
        op: 'upsert',
        entity_id: item.id,
        base_version: 0,
        payload: {
          text: item.text,
          is_checked: item.is_checked,
          sort_order: item.sort_order,
          created_at: item.created_at,
          updated_at: item.updated_at,
        },
        created_at: now,
      });
      setPendingCount((c) => c + 1);
      scheduleSync(350);
    },
    [scheduleSync]
  );

  const handleToggleShoppingItem = useCallback(
    async (item: ShoppingItem) => {
      const now = Date.now();
      const updated: ShoppingItem = { ...item, is_checked: !item.is_checked, updated_at: now };
      setShoppingItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
      await putShoppingItems([updated]);
      await enqueueMutation({
        mutation_id: newUUIDv7(),
        entity: 'shopping_item',
        op: 'upsert',
        entity_id: updated.id,
        base_version: updated.version,
        payload: {
          text: updated.text,
          is_checked: updated.is_checked,
          sort_order: updated.sort_order,
          created_at: updated.created_at,
          updated_at: updated.updated_at,
        },
        created_at: now,
      });
      setPendingCount((c) => c + 1);
      scheduleSync(350);
    },
    [scheduleSync]
  );

  const handleReorderShoppingItem = useCallback(
    async (item: ShoppingItem, newSortOrder: string) => {
      const now = Date.now();
      const updated: ShoppingItem = { ...item, sort_order: newSortOrder, updated_at: now };
      setShoppingItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
      await putShoppingItems([updated]);
      await enqueueMutation({
        mutation_id: newUUIDv7(),
        entity: 'shopping_item',
        op: 'upsert',
        entity_id: updated.id,
        base_version: updated.version,
        payload: {
          text: updated.text,
          is_checked: updated.is_checked,
          sort_order: updated.sort_order,
          created_at: updated.created_at,
          updated_at: updated.updated_at,
        },
        created_at: now,
      });
      setPendingCount((c) => c + 1);
      scheduleSync(350);
    },
    [scheduleSync]
  );

  const deleteShoppingBatchWithUndo = useCallback(
    async (batch: ShoppingItem[]) => {
      if (batch.length === 0) return;
      const now = Date.now();
      const ids = new Set(batch.map((i) => i.id));
      setShoppingItems((prev) => prev.filter((i) => !ids.has(i.id)));
      for (const item of batch) {
        await deleteShoppingItemLocal(item.id);
        await enqueueMutation({
          mutation_id: newUUIDv7(),
          entity: 'shopping_item',
          op: 'delete',
          entity_id: item.id,
          base_version: item.version,
          payload: {},
          created_at: now,
        });
      }
      setPendingCount((c) => c + batch.length);
      scheduleSync(400);

      showToast(t.clearedItemsToast(batch.length), t.undo, async () => {
        const undoTime = Date.now();
        const restored = batch.map((i) => ({ ...i, deleted_at: null, updated_at: undoTime }));
        setShoppingItems((prev) => [...prev, ...restored]);
        await putShoppingItems(restored);
        for (const item of restored) {
          await enqueueMutation({
            mutation_id: newUUIDv7(),
            entity: 'shopping_item',
            op: 'upsert',
            entity_id: item.id,
            base_version: item.version,
            payload: {
              text: item.text,
              is_checked: item.is_checked,
              sort_order: item.sort_order,
              created_at: item.created_at,
              updated_at: undoTime,
            },
            created_at: undoTime,
          });
        }
        setToast(null);
        scheduleSync(300);
      });
    },
    [scheduleSync, showToast, t]
  );

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  };

  if (booting) {
    return (
      <div className="auth-page">
        <img className="auth-logo" src="/icons/icon-192.png" alt="Kluddra" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <AuthScreen
        serverInfo={serverInfo}
        t={t}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const activeNotesCount = notes.filter((n) => !n.trashed_at && !n.purged_at).length;
  const uncheckedShoppingCount = shoppingItems.filter((i) => !i.deleted_at && !i.is_checked).length;
  const trashedCount = notes.filter((n) => !!n.trashed_at && !n.purged_at).length;

  const syncLabel =
    syncState === 'syncing'
      ? t.syncSyncing
      : syncState === 'offline'
        ? t.syncOffline
        : syncState === 'error'
          ? t.syncError
          : pendingCount > 0
            ? t.pendingMutations(pendingCount)
            : syncState === 'synced'
              ? t.syncSynced
              : t.syncIdle;

  return (
    <div className="app-shell">
      <aside className="nav-rail" aria-label="Main navigation">
        <div className="rail-brand">
          <img src="/icons/icon-192.png" alt="Kluddra" />
          <span className="rail-brand-name">{t.appName}</span>
        </div>

        <button
          type="button"
          className="primary-btn rail-new-btn"
          onClick={handleCreateNote}
        >
          <Plus size={18} />
          <span>{t.newNote}</span>
        </button>

        <nav className="rail-nav-list">
          <button
            type="button"
            className={`rail-item${tab === 'notes' ? ' active' : ''}`}
            onClick={() => setTab('notes')}
          >
            <FileText size={18} />
            <span>{t.navNotes}</span>
            {activeNotesCount > 0 && <span className="rail-badge">{activeNotesCount}</span>}
          </button>

          <button
            type="button"
            className={`rail-item${tab === 'shopping' ? ' active' : ''}`}
            onClick={() => setTab('shopping')}
          >
            <ShoppingBag size={18} />
            <span>{t.navShopping}</span>
            {uncheckedShoppingCount > 0 && (
              <span className="rail-badge">{uncheckedShoppingCount}</span>
            )}
          </button>

          <button
            type="button"
            className={`rail-item${tab === 'trash' ? ' active' : ''}`}
            onClick={() => setTab('trash')}
          >
            <Trash2 size={18} />
            <span>{t.navTrash}</span>
            {trashedCount > 0 && <span className="rail-badge">{trashedCount}</span>}
          </button>

          <button
            type="button"
            className={`rail-item${tab === 'settings' ? ' active' : ''}`}
            onClick={() => setTab('settings')}
          >
            <Settings size={18} />
            <span>{t.navSettings}</span>
          </button>
        </nav>

        <div className="rail-footer">
          <button
            type="button"
            className={`sync-pill ${syncState}`}
            onClick={() => void triggerSync()}
            title={t.syncNow}
          >
            {syncState === 'offline' ? (
              <CloudOff size={15} />
            ) : syncState === 'syncing' ? (
              <RefreshCw size={15} className="spin" />
            ) : (
              <Cloud size={15} />
            )}
            <span>{syncLabel}</span>
          </button>

          <div className="rail-actions-row">
            <button
              type="button"
              className="icon-chip-btn"
              onClick={() => setThemePref(effectiveTheme === 'dark' ? 'light' : 'dark')}
              title={effectiveTheme === 'dark' ? t.themeLight : t.themeDark}
              aria-label="Toggle theme"
            >
              {effectiveTheme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <button
              type="button"
              className="icon-chip-btn"
              onClick={() => setLocale(locale === 'sv' ? 'en' : 'sv')}
              title={t.settingsLanguage}
            >
              {locale.toUpperCase()}
            </button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        {tab === 'notes' && (
          <NotesWorkspace
            notes={notes}
            selectedNoteId={selectedNoteId}
            searchQuery={searchQuery}
            sortMode={sortMode}
            layoutMode={layoutMode}
            locale={locale}
            t={t}
            searchInputRef={searchInputRef}
            onSearchChange={setSearchQuery}
            onSortChange={setSortMode}
            onLayoutChange={setLayoutMode}
            onSelectNote={setSelectedNoteId}
            onCreateNote={handleCreateNote}
            onSaveContent={handleSaveNoteContent}
            onChangeColor={handleChangeNoteColor}
            onTogglePin={handleToggleNotePin}
            onToggleLock={handleToggleNoteLock}
            onTrashNote={handleTrashNote}
          />
        )}

        {tab === 'shopping' && (
          <ShoppingView
            items={shoppingItems}
            t={t}
            onAddItem={handleAddShoppingItem}
            onToggleItem={handleToggleShoppingItem}
            onReorderItem={handleReorderShoppingItem}
            onDeleteItem={(item) => void deleteShoppingBatchWithUndo([item])}
            onClearChecked={(itemsToClear) => void deleteShoppingBatchWithUndo(itemsToClear)}
            onClearAll={(itemsToClear) => void deleteShoppingBatchWithUndo(itemsToClear)}
          />
        )}

        {tab === 'trash' && (
          <TrashView
            notes={notes}
            t={t}
            onRestore={handleRestoreNote}
            onPurge={handlePurgeNote}
          />
        )}

        {tab === 'settings' && (
          <SettingsView
            username={username}
            syncMeta={syncMeta}
            themePref={themePref}
            locale={locale}
            canInstallPwa={installPrompt !== null}
            t={t}
            onThemeChange={setThemePref}
            onLocaleChange={setLocale}
            onSyncNow={() => void triggerSync()}
            onInstallPwa={() => void handleInstallPwa()}
            onSignOut={() => void handleSignOut()}
            onToast={(m) => showToast(m)}
          />
        )}
      </main>

      {toast && (
        <div className="toast-bar" role="status">
          <span>{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button type="button" className="toast-action" onClick={toast.onAction}>
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
