export type NoteColorKey =
  | 'lavender'
  | 'lilac'
  | 'rose'
  | 'salmon'
  | 'peach'
  | 'butter'
  | 'lemon'
  | 'pistachio'
  | 'sage'
  | 'mint'
  | 'aqua'
  | 'sky'
  | 'periwinkle'
  | 'sand'
  | 'neutral';

export const NOTE_COLOR_KEYS: NoteColorKey[] = [
  'lavender',
  'lilac',
  'rose',
  'salmon',
  'peach',
  'butter',
  'lemon',
  'pistachio',
  'sage',
  'mint',
  'aqua',
  'sky',
  'periwinkle',
  'sand',
  'neutral',
];

export interface ServerInfo {
  api_version: string;
  server_version: string;
  instance_id: string;
  setup_required: boolean;
}

export interface User {
  id: string;
  username: string;
  is_admin: boolean;
  created_at: number;
  updated_at: number;
}

export interface AuthTokensResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  session_id: string;
  user: User;
}

export interface SessionInfo {
  id: string;
  device_name: string;
  created_at: number;
  last_used_at: number;
  expires_at: number;
  current: boolean;
}

export interface Note {
  id: string;
  title: string;
  body: string;
  color: NoteColorKey | string;
  is_pinned: boolean;
  is_read_only: boolean;
  version: number;
  server_seq: number;
  conflict_of_note_id?: string | null;
  created_at: number;
  updated_at: number;
  trashed_at?: number | null;
  purged_at?: number | null;
}

export interface ShoppingItem {
  id: string;
  text: string;
  is_checked: boolean;
  sort_order: string;
  version: number;
  server_seq: number;
  created_at: number;
  updated_at: number;
  deleted_at?: number | null;
}

export type SyncEntityType = 'note' | 'shopping_item';
export type SyncOpType =
  | 'upsert'
  | 'set_pin'
  | 'set_lock'
  | 'set_color'
  | 'trash'
  | 'restore'
  | 'purge'
  | 'delete';

export interface OutboxMutation {
  mutation_id: string;
  entity: SyncEntityType;
  op: SyncOpType;
  entity_id: string;
  base_version: number;
  payload: Record<string, unknown>;
  created_at: number;
}

export interface SyncMutationResult {
  mutation_id: string;
  entity: SyncEntityType;
  entity_id: string;
  status: 'applied' | 'conflict_copy_created' | 'duplicate' | 'rejected';
  error_code?: string;
  error_message?: string;
  note?: Note | null;
  conflict_copy?: Note | null;
  shopping_item?: ShoppingItem | null;
}

export interface SyncPushResponse {
  instance_id: string;
  current_seq: number;
  results: SyncMutationResult[];
}

export interface SyncPullResponse {
  instance_id: string;
  server_version?: string;
  api_version?: string;
  current_seq: number;
  has_more: boolean;
  notes: Note[];
  shopping_items: ShoppingItem[];
}

export interface SyncMeta {
  key: 'singleton';
  last_seq: number;
  instance_id: string | null;
  server_version: string | null;
  username: string | null;
  last_synced_at: number | null;
}

export type SyncStateKind = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export type NoteSortMode = 'updated_desc' | 'created_desc' | 'title_asc' | 'color';
export type ThemePreference = 'system' | 'light' | 'dark';
export type LocaleCode = 'sv' | 'en';
