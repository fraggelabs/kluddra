import type { LocaleCode, NoteColorKey } from '../types';

export interface Translations {
  appName: string;
  tagline: string;
  navNotes: string;
  navShopping: string;
  navTrash: string;
  navSettings: string;
  newNote: string;
  searchPlaceholder: string;
  pinned: string;
  notes: string;
  untitled: string;
  emptyNotesTitle: string;
  emptyNotesBody: string;
  emptySearchTitle: string;
  emptySearchBody: string;
  selectNotePromptTitle: string;
  selectNotePromptBody: string;
  titlePlaceholder: string;
  bodyPlaceholder: string;
  pin: string;
  unpin: string;
  lock: string;
  unlock: string;
  readOnlyBanner: string;
  conflictBanner: string;
  moveToTrash: string;
  color: string;
  bold: string;
  checklist: string;
  numberedList: string;
  plainLine: string;
  saved: string;
  saving: string;
  sortUpdated: string;
  sortCreated: string;
  sortTitle: string;
  sortColor: string;
  viewGrid: string;
  viewList: string;
  shoppingTitle: string;
  shoppingLeft: (count: number) => string;
  shoppingAllDone: string;
  addItemPlaceholder: string;
  checkedHeader: (count: number) => string;
  clearChecked: string;
  clearAll: string;
  confirmClearAll: string;
  undo: string;
  clearedItemsToast: (count: number) => string;
  trashTitle: string;
  trashEmptyTitle: string;
  trashEmptyBody: string;
  restore: string;
  deleteForever: string;
  confirmDeleteForever: string;
  settingsTitle: string;
  settingsAccount: string;
  settingsServer: string;
  settingsAppearance: string;
  settingsLanguage: string;
  settingsSessions: string;
  settingsData: string;
  themeSystem: string;
  themeLight: string;
  themeDark: string;
  signedInAs: string;
  serverVersion: string;
  lastSynced: string;
  never: string;
  syncNow: string;
  exportJson: string;
  exportSuccess: string;
  signOut: string;
  revokeOthers: string;
  revokeSession: string;
  currentDevice: string;
  activeSessionsEmpty: string;
  syncIdle: string;
  syncSyncing: string;
  syncSynced: string;
  syncOffline: string;
  syncError: string;
  pendingMutations: (count: number) => string;
  loginTitle: string;
  loginSubtitle: string;
  setupTitle: string;
  setupSubtitle: string;
  setupCodeLabel: string;
  usernameLabel: string;
  passwordLabel: string;
  deviceNameLabel: string;
  signInButton: string;
  createAccountButton: string;
  signingIn: string;
  installPwa: string;
  keyboardHints: string;
  colors: Record<NoteColorKey, string>;
}

const sv: Translations = {
  appName: 'Kluddra',
  tagline: 'Dina anteckningar. Din enhet. Ditt eget moln.',
  navNotes: 'Anteckningar',
  navShopping: 'Inköpslista',
  navTrash: 'Papperskorg',
  navSettings: 'Inställningar',
  newNote: 'Ny anteckning',
  searchPlaceholder: 'Sök anteckningar… (Ctrl+K)',
  pinned: 'FASTKLISTRADE',
  notes: 'ANTECKNINGAR',
  untitled: 'Namnlös anteckning',
  emptyNotesTitle: 'Fånga din första tanke',
  emptyNotesBody: 'Klicka på Ny anteckning eller tryck Ctrl+N. Allt sparas automatiskt och synkas med din server.',
  emptySearchTitle: 'Inga träffar',
  emptySearchBody: 'Prova ett annat sökord eller rensa sökfältet.',
  selectNotePromptTitle: 'Välj en anteckning',
  selectNotePromptBody: 'Klicka på en anteckning till vänster eller skapa en ny med Ctrl+N.',
  titlePlaceholder: 'Titel (valfri)',
  bodyPlaceholder: 'Börja skriva…',
  pin: 'Fäst överst',
  unpin: 'Lossa',
  lock: 'Lås (skrivskydda)',
  unlock: 'Lås upp',
  readOnlyBanner: 'Skrivskyddad anteckning — klicka på Lås upp för att redigera.',
  conflictBanner: 'Konfliktkopia sparad vid samtidig redigering på en annan enhet — inga ändringar gick förlorade.',
  moveToTrash: 'Flytta till papperskorg',
  color: 'Färg',
  bold: 'Fetstil (Ctrl+B)',
  checklist: 'Checklista',
  numberedList: 'Numrerad lista',
  plainLine: 'Vanlig text',
  saved: 'Sparad',
  saving: 'Sparar…',
  sortUpdated: 'Senast ändrad',
  sortCreated: 'Senast skapad',
  sortTitle: 'Titel (A–Ö)',
  sortColor: 'Färg',
  viewGrid: 'Rutnät',
  viewList: 'Lista',
  shoppingTitle: 'Inköpslista',
  shoppingLeft: (n) => `${n} kvar`,
  shoppingAllDone: 'Allt avbockat!',
  addItemPlaceholder: 'Lägg till vara…',
  checkedHeader: (n) => `AVBOCKADE (${n})`,
  clearChecked: 'Rensa avbockade',
  clearAll: 'Rensa alla',
  confirmClearAll: 'Rensa hela inköpslistan?',
  undo: 'Ångra',
  clearedItemsToast: (n) => `Rensade ${n} ${n === 1 ? 'vara' : 'varor'}`,
  trashTitle: 'Papperskorg',
  trashEmptyTitle: 'Papperskorgen är tom',
  trashEmptyBody: 'Borttagna anteckningar hamnar här innan de raderas permanent.',
  restore: 'Återställ',
  deleteForever: 'Radera permanent',
  confirmDeleteForever: 'Radera denna anteckning permanent? Detta kan inte ångras.',
  settingsTitle: 'Inställningar',
  settingsAccount: 'Konto & Synk',
  settingsServer: 'Kluddra Server',
  settingsAppearance: 'Utseende',
  settingsLanguage: 'Språk',
  settingsSessions: 'Aktiva enheter',
  settingsData: 'Data & Export',
  themeSystem: 'System',
  themeLight: 'Ljust',
  themeDark: 'Mörkt',
  signedInAs: 'Inloggad som',
  serverVersion: 'Serverversion',
  lastSynced: 'Senast synkad',
  never: 'Aldrig',
  syncNow: 'Synka nu',
  exportJson: 'Ladda ner JSON-export',
  exportSuccess: 'JSON-export nedladdad',
  signOut: 'Logga ut & rensa lokal cache',
  revokeOthers: 'Logga ut andra enheter',
  revokeSession: 'Logga ut',
  currentDevice: 'Denna webbläsare',
  activeSessionsEmpty: 'Inga andra aktiva enheter.',
  syncIdle: 'Redo',
  syncSyncing: 'Synkar…',
  syncSynced: 'Synkad',
  syncOffline: 'Offline-läge',
  syncError: 'Synkfel',
  pendingMutations: (n) => `${n} väntar på synk`,
  loginTitle: 'Logga in på Kluddra',
  loginSubtitle: 'Anslut till din självhostade Kluddra-server med samma konto som i Android-appen.',
  setupTitle: 'Första konfigurationen',
  setupSubtitle: 'Ange din engångskod från serverloggarna och skapa ditt admin-konto.',
  setupCodeLabel: 'Installationskod',
  usernameLabel: 'Användarnamn',
  passwordLabel: 'Lösenord',
  deviceNameLabel: 'Enhetsnamn',
  signInButton: 'Logga in',
  createAccountButton: 'Skapa konto & anslut',
  signingIn: 'Loggar in…',
  installPwa: 'Installera Windows-app',
  keyboardHints: 'Ctrl+N ny · Ctrl+K sök · Ctrl+B fetstil',
  colors: {
    lavender: 'Lavendel',
    lilac: 'Syren',
    rose: 'Ros',
    salmon: 'Lax',
    peach: 'Persika',
    butter: 'Smörgul',
    lemon: 'Citron',
    pistachio: 'Pistasch',
    sage: 'Salvia',
    mint: 'Mint',
    aqua: 'Turkos',
    sky: 'Himmel',
    periwinkle: 'Kornblå',
    sand: 'Sand',
    neutral: 'Neutral',
  },
};

const en: Translations = {
  appName: 'Kluddra',
  tagline: 'Your data. Your device. Your own cloud.',
  navNotes: 'Notes',
  navShopping: 'Shopping',
  navTrash: 'Trash',
  navSettings: 'Settings',
  newNote: 'New note',
  searchPlaceholder: 'Search notes… (Ctrl+K)',
  pinned: 'PINNED',
  notes: 'NOTES',
  untitled: 'Untitled note',
  emptyNotesTitle: 'Capture your first thought',
  emptyNotesBody: 'Click New note or press Ctrl+N. Everything saves automatically and syncs with your server.',
  emptySearchTitle: 'No matching notes',
  emptySearchBody: 'Try a different keyword or clear the search filter.',
  selectNotePromptTitle: 'Select a note',
  selectNotePromptBody: 'Pick a note on the left or press Ctrl+N to start writing.',
  titlePlaceholder: 'Title (optional)',
  bodyPlaceholder: 'Start writing…',
  pin: 'Pin to top',
  unpin: 'Unpin',
  lock: 'Lock (read-only)',
  unlock: 'Unlock',
  readOnlyBanner: 'Read-only note — click Unlock to edit.',
  conflictBanner: 'Conflict copy created from concurrent edits on another device — nothing was lost.',
  moveToTrash: 'Move to trash',
  color: 'Color',
  bold: 'Bold (Ctrl+B)',
  checklist: 'Checklist',
  numberedList: 'Numbered list',
  plainLine: 'Plain text',
  saved: 'Saved',
  saving: 'Saving…',
  sortUpdated: 'Last modified',
  sortCreated: 'Newest created',
  sortTitle: 'Title (A–Z)',
  sortColor: 'Color',
  viewGrid: 'Grid',
  viewList: 'List',
  shoppingTitle: 'Shopping',
  shoppingLeft: (n) => `${n} left`,
  shoppingAllDone: 'All checked!',
  addItemPlaceholder: 'Add item…',
  checkedHeader: (n) => `CHECKED (${n})`,
  clearChecked: 'Clear checked',
  clearAll: 'Clear all',
  confirmClearAll: 'Clear the entire shopping list?',
  undo: 'Undo',
  clearedItemsToast: (n) => `Cleared ${n} ${n === 1 ? 'item' : 'items'}`,
  trashTitle: 'Trash',
  trashEmptyTitle: 'Trash is empty',
  trashEmptyBody: 'Deleted notes stay here until you permanently remove them.',
  restore: 'Restore',
  deleteForever: 'Delete permanently',
  confirmDeleteForever: 'Permanently delete this note? This cannot be undone.',
  settingsTitle: 'Settings',
  settingsAccount: 'Account & Sync',
  settingsServer: 'Kluddra Server',
  settingsAppearance: 'Appearance',
  settingsLanguage: 'Language',
  settingsSessions: 'Active devices',
  settingsData: 'Data & Export',
  themeSystem: 'System',
  themeLight: 'Light',
  themeDark: 'Dark',
  signedInAs: 'Signed in as',
  serverVersion: 'Server version',
  lastSynced: 'Last synced',
  never: 'Never',
  syncNow: 'Sync now',
  exportJson: 'Download JSON export',
  exportSuccess: 'JSON export downloaded',
  signOut: 'Sign out & clear local cache',
  revokeOthers: 'Sign out other devices',
  revokeSession: 'Sign out',
  currentDevice: 'This browser',
  activeSessionsEmpty: 'No other active devices.',
  syncIdle: 'Ready',
  syncSyncing: 'Syncing…',
  syncSynced: 'Synced',
  syncOffline: 'Offline mode',
  syncError: 'Sync error',
  pendingMutations: (n) => `${n} pending sync`,
  loginTitle: 'Sign in to Kluddra',
  loginSubtitle: 'Connect to your self-hosted Kluddra Server with the same account as on Android.',
  setupTitle: 'Initial server setup',
  setupSubtitle: 'Enter the one-time setup code from your server logs and create your admin account.',
  setupCodeLabel: 'Setup code',
  usernameLabel: 'Username',
  passwordLabel: 'Password',
  deviceNameLabel: 'Device name',
  signInButton: 'Sign in',
  createAccountButton: 'Create account & connect',
  signingIn: 'Signing in…',
  installPwa: 'Install desktop app',
  keyboardHints: 'Ctrl+N new · Ctrl+K search · Ctrl+B bold',
  colors: {
    lavender: 'Lavender',
    lilac: 'Lilac',
    rose: 'Rose',
    salmon: 'Salmon',
    peach: 'Peach',
    butter: 'Butter',
    lemon: 'Lemon',
    pistachio: 'Pistachio',
    sage: 'Sage',
    mint: 'Mint',
    aqua: 'Aqua',
    sky: 'Sky',
    periwinkle: 'Periwinkle',
    sand: 'Sand',
    neutral: 'Neutral',
  },
};

export function detectDefaultLocale(): LocaleCode {
  const saved = localStorage.getItem('kluddra_locale');
  if (saved === 'sv' || saved === 'en') return saved;
  return navigator.language.toLowerCase().startsWith('sv') ? 'sv' : 'en';
}

export function getTranslations(locale: LocaleCode): Translations {
  return locale === 'sv' ? sv : en;
}
