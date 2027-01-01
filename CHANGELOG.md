# Changelog

All notable changes to **Kluddra** are documented in this file.
Each tagged release (`vX.Y.Z`) automatically publishes a signed Android APK on GitHub Releases and a multi-arch (`amd64`/`arm64`) Docker server image on GHCR.

## [1.1.14] — 2027-01-01

### Android Pinned Notes Masonry Layout
- **True height-balanced masonry in `PinnedNotesContainer` (`NotesOverviewScreen`):** Replaced the alternating `index % 2` left/right split with a custom `PinnedStaggeredGrid` Compose `Layout` that measures each pinned card's actual pixel height and always places the next card in the shortest column — matching `LazyVerticalStaggeredGrid` and eliminating awkward gaps when pinned cards have uneven heights.

---

## [1.1.13] — 2026-12-29

### Android Scroll & Jank Audit Optimizations
- **Featherweight `ShoppingItemRow` & zero-recomposition keyboard insets (`ShoppingListScreen`):** Removed per-row `collectIsPressedAsState` + `animateFloatAsState` coroutines during scroll, deferred checkbox spring updates into `drawBehind` / `graphicsLayer`, collapsed double card shadow+clip into a single `Modifier.shadow(..., clip = true)`, and moved `WindowInsets.ime` measurement/observation into `Modifier.layout` and `snapshotFlow` (0 recompositions while the keyboard slides).
- **Cached resting FAB shadow & draw-phase sync indicator (`ExpressiveComponents`):** Added `RestingFabShadowCache` to `KluddraAddFab` so the 9-petal Cookie shadow blur is rasterized once per size/theme into an `ImageBitmap` and blitted in `< 0.05 ms` on redraws, and deferred `DiscreetSyncIndicator` alpha/scale animations into `graphicsLayer` (zero 120 Hz recompositions or offscreen alpha layers).
- **Preserved tab scroll positions & zero unstable Compose params (`KluddraAppShell`, `NotesOverviewScreen`, `NoteDateFormatter`):** Hoisted `notesGridState` and `shoppingListState` across Notes ↔ Shopping tab switches, synced single-pane back chrome via `SideEffect`, wrapped pinned notes and pre-resolved date context in `@Immutable` holders (`0` unstable composable parameters across the entire app), and added a fast-path `NoteDateFormatter.formatTimestamp` overload.
- **Lighter read-only editor rendering, pre-compiled regex, and refreshed ART Baseline Profile (`NoteEditorScreen`, `NoteRepository`, `SettingsScreen`, `baseline-prof.txt`, `build.gradle.kts`):** Cached inline bold rendering in read-only mode (while keeping `verticalScroll` intact for full-note text selection), replaced `onGloballyPositioned` `MutableState` writes with a non-snapshot bounds holder, pre-compiled search/token regexes, added `contentType` to Settings sections, enabled opt-in `-PcomposeCompilerReports=true`, and captured a fresh ART Baseline Profile covering all hot paths.

---

## [1.1.12] — 2026-12-28

### Web App & Password Manager Autofill
- **Fixed Proton Pass & password-manager autofill on the Web username field (`AuthScreen`):** Removed React `autoFocus` from `#username` (which focused the input before browser extensions finished attaching focus listeners in the SPA), added `method="post"` on the login `<form>`, and moved the optional `#device-name` input outside `<form>` so password managers always see a clean 2-field `username` + `current-password` login form.
- **Bumped Web PWA service worker cache (`sw.js`):** Updated shell cache to `kluddra-shell-v6` so existing web/PWA installs pick up the updated login form cleanly.

---

## [1.1.11] — 2026-12-28

### Android 120 Hz Touch Responsiveness & Zero-Drop Scrolling
- **Native Android Framework touch/fling physics (`KluddraApp`):** Enabled `AndroidComposeUiFlags.isFrameworkVelocityTrackerEnabled = true` so scroll and fling responsiveness match native `RecyclerView` apps on 120 Hz touch digitizers.
- **Featherweight `NoteCard` & zero-recomposition pull-to-refresh (`ExpressiveComponents`, `NotesOverviewScreen`, `ShoppingListScreen`):** Removed all 3 unconditional per-card coroutines / 2 `Animatable`s / snapshot `graphicsLayer` lambda from `NoteCard` (replaced with a single static `Modifier.shadow(..., clip = true)` and conditional dual-pane selection ring), drew card fade-out directly in `drawWithContent` (1 fewer `LayoutNode` per card), and moved `isAtTop` + `isScrollInProgress` into `snapshotFlow`. Cut scroll p90 CPU+RenderThread time by **−54 %** (`22.76 → 10.56 ms`), max spikes by **−64 %** (`37.14 → 13.20 ms`), and >16.67 ms drops to **0**.
- **Instant frame-0 note open & per-row editor recomposition (`KluddraAppShell`, `NoteEditorViewModel`, `NoteEditorScreen`):** Scoped `notesState` and `editorState` inside `listPane` / `detailPane`, updated `isInSinglePaneEditor` synchronously on tap, seeded `NoteEditorViewModel.openNote()` immediately from `NoteListItem` (eliminating blank Lavender flashes and 260 ms color-tween stutters) with off-main-thread `Dispatchers.Default` Markdown parsing, moved `fieldValues[block.uid]` reads inside `NoteBlockRow`, and unlocked text focusability immediately after the first layout frame so first-tap editing engages with 0 delay while never auto-opening the keyboard.

---

## [1.1.10] — 2026-12-27

### Android 120 Hz True High Refresh Rate Fix
- **Opted out of Android 15/16 ARR 60 Hz power-saving throttling (`MainActivity`):** Set `window.isFrameRatePowerSavingsBalanced = false` and `window.frameRateBoostOnTouchEnabled = true` on API 35+, and requested the display's maximum supported refresh rate via `window.attributes.preferredRefreshRate` on high-refresh-rate panels (≥ 75 Hz). Hardware LTPO still scales down when idle and system 60 Hz / Battery Saver ceilings remain respected.
- **Removed buggy Compose `1.12.1` `Modifier.preferredFrameRate(...)` calls:** Removed `.preferredFrameRate(if (...isScrollInProgress) High else Default)` from `NotesOverviewScreen`, `ShoppingListScreen`, and `NoteEditorScreen` after verifying that `FrameRateCategory.Default` (`Float.NaN`) triggers `NaN != NaN` draw invalidations, adds an extra full-list `graphicsLayer`, and forces full-screen recompositions at scroll start/stop.
- **Zero-recomposition pull-to-refresh & single-layer `NoteCard`:** Switched `KluddraPullToRefreshBox` to read `isScrollInProgress` via `snapshotFlow` (eliminating scroll start/stop recompositions) and merged `NoteCard`'s shadow, press scale, and rounded `clip = true` into one single `graphicsLayer`.

---

## [1.1.9] — 2026-12-27

### Android 120 Hz Smoothness & Rendering
- **Eliminated double GPU `graphicsLayer` on every `NoteCard`:** Merged press scale and card elevation shadow into a single `Modifier.graphicsLayer` in `ExpressiveComponents.kt`, halving RenderNode count during scrolling.
- **Explicit 120 Hz Adaptive Refresh Rate (ARR) voting:** Added `Modifier.preferredFrameRate(FrameRateCategory.High)` during active scrolling in `NotesOverviewScreen`, `ShoppingListScreen`, and `NoteEditorScreen` (returning to `Default` when idle), preventing Android 15/16 LTPO displays from falling back to 60 Hz during flings.
- **Fixed `KluddraAddFab` morph outline caching & trimmed Baseline Profile:** Fixed `MorphPolygonShape` so the Cookie-to-Circle press morph animates smoothly while keeping a cached resting shape at idle, and trimmed 4,010 duplicate AndroidX rules from `baseline-prof.txt` (`4,944 → 934` focused Kluddra rules).

### Server, Android & Web Sync
- **Included `server_version` in sync `ETag`:** Updated `ETag` format to `W/"<instance_id>:<server_version>:<seq>"` across Server, Android, and Web so upgrading the server always invalidates the cached ETag and updates the displayed server version immediately on the first sync even without note edits.

---

## [1.1.8] — 2026-12-27

### Android Performance & Stability
- **Faster cold start & zero Main Thread I/O:** Cached Android Keystore `SecretKey` in memory and moved Keystore crypto, DataStore credential reads, `OkHttp`/`Ktor` lazy initialization, `WorkManager` scheduling, JSON serialization, and sync orchestration off the Main Thread (verified 0 `StrictMode` violations).
- **Smoother 120 Hz scrolling & editing:** Added lightweight Room projections (`NoteListItem` capped at 1,024 chars with `has_more_body` + dedicated trash index `MIGRATION_3_4`), moved card preview Markdown parsing onto `Dispatchers.Default`, isolated `NoteEditorScreen`'s docked toolbar recompositions, eliminated `Integer` boxing in `BoldMarkdownVisualTransformation`, deferred animations into `graphicsLayer`/`drawBehind`, cached `DateTimeFormatter`, and reached 0 unstable composable parameters.
- **Reliable `onCleared()` persistence & Baseline Profiles:** Flushed final unsaved edits on a shared `applicationScope` so ViewModel destruction never cancels pending saves, removed unused Compose dependencies, and bundled `androidx.profileinstaller` with a device-recorded ART Baseline Profile (~12% faster cold start).

### Server, Sync & Web Performance
- **Fixed sync pagination edge case (`GET /api/v1/sync`):** Trimmed paginated pages to a contiguous `(sinceSeq, cutoffSeq]` window so initial syncs with >200 notes and newer shopping items never skip notes.
- **Fixed Web App 30s delta polling (`?since=`):** Fixed `web/src/lib/api.ts` sending `?since_seq=` instead of `?since=` (plus server-side backwards-compatible fallback for cached PWAs).
- **HTTP gzip & conditional `ETag` / `304 Not Modified`:** Added pooled gzip compression for JSON API & embedded Web App assets (cutting initial sync payload ~97% and Web JS/CSS ~70%), short-circuited caught-up pulls, and added backwards-compatible `ETag` / `If-None-Match` (`304 Not Modified`, 0 bytes) across Server, Android, and Web.
- **SQLite WAL concurrency, streaming exports & Docker polish:** Separated SQLite `ReadDB` (4 concurrent readers) from serialized `BEGIN IMMEDIATE` `WriterDB`, added a 30s in-memory session cache with instant revocation invalidation, added cleanup/session indexes (`006_performance_indexes.sql`), streamed JSON & Markdown ZIP exports directly to the response (~88% less ZIP memory), waited cleanly on background maintenance during `SIGTERM`, fixed `deploy/docker-compose.dev.yml` build context, and added BuildKit cache mounts in `server/Dockerfile`.

---

## [1.1.7] — 2026-12-26

### Autofill & Password Managers (Web & Android)
- **Fixed Proton Pass / password manager autofill filling password into the username field:**
  - **Web (`AuthScreen.tsx`):** Added explicit `id`/`name` (`username`, `password`) with matching `<label htmlFor>` associations, disabled autocapitalize/autocorrect on username, and marked Setup Code and Device Name fields with `autocomplete="off"` + `data-protonpass-ignore="true"` (`data-1p-ignore`, `data-bwignore`, `data-lpignore`) so password managers never misclassify fields.
  - **Android (`OnboardingScreen.kt`):** Added Jetpack Compose `Modifier.semantics { contentType = ContentType.Username / NewUsername / Password / NewPassword }` autofill hints so Android Autofill (Proton Pass, Bitwarden, Google Password Manager) always targets the exact right field.

### Notes Overview (Web & Android Tablet Dual-Pane)
- **Defer moving edited notes to #1 until you leave the note:** In dual-pane views (Web App and Android Tablet), editing a note now keeps its card calmly anchored in its original list position while you type (instead of jumping to the top on the first auto-save), and promotes it to #1 as soon as you switch to another note or exit the editor.

---

## [1.1.6] — 2026-12-26

### Web App
- **Eliminated remaining editor focus loss during continuous typing and server sync:**
  - `NoteEditor` now never resets `title`/`blocks` while the user's cursor is actively focused inside the editor (`editorCardRef.current.contains(document.activeElement)`), and reuses existing block `uid`s when applying external sync updates so React never unmounts `<input>` elements.
  - Stabilized `App.tsx` note mutation callbacks (`notesRef` instead of `[notes]` dependency) and isolated `NoteEditor`'s unmount flush (`[]` with `onSaveContentRef`) so background `setNotes()` updates never trigger the unmount cleanup mid-typing.
  - Bumped PWA Service Worker cache (`kluddra-shell-v2`) to ensure clean automatic cache refresh on update.

---

## [1.1.5] — 2026-12-26

### Shopping List (Android & Web)
- **Fixed top-pinned `+ Add item...` bar & prepend new items at top:** Moved the shopping input pill to a permanent top slot directly beneath the header so opening and closing the keyboard produces **0 px screen shift/jump** and new items appear immediately underneath in full view above the keyboard. Unified compact lowercase ASCII `sort_order` prepending across Android (`FractionalOrder.before`) and Web (`sortOrderBetween`).

### Colors & Contrast (Android & Web)
- **Fixed white-on-white `Neutral` note card in Light Mode (especially inside the Pinned tray):** Replaced pure white `#FFFFFF` Neutral cards in Light Mode with cool Nordic slate-mist gray (`#CFD5E4` with `#181A22` ink, 11.8:1 text contrast) and slightly deepened Light `Lavender` (`#D5C5FA`), backed by automated perceptual-distance tests guaranteeing every color stands out clearly against both the Light/Dark canvas and Pinned tray.

### Web App
- **Fixed editor input losing focus on auto-save / server sync:** `NoteEditor` no longer re-parses blocks with fresh React `uid` keys when `updated_at` or `version` changes with identical local content, preserving uninterrupted typing focus and cursor position across every auto-save and sync round-trip (plus flushes pending edits on note switch/unmount).

---

## [1.1.4] — 2026-12-25

### Android
- **Eliminated dark/black horizontal band above the rising keyboard on the Shopping tab:** Moved IME bottom clearance inside `ShoppingListScreen`'s `LazyColumn` (`ImeInlineBottomSpacer` + `ShoppingImeAutoScrollEffect`) so shopping items render continuously behind the rising keyboard instead of being hard-clipped by an external bottom spacer, smoothly gliding `+ Add item...` up alongside the keyboard, and synced `MainActivity` / `themes.xml` `windowBackground` to Kluddra's exact light/dark canvas color so Android never flashes a black window background during IME animations.

---

## [1.1.3] — 2026-12-25

### Colors & Contrast (Server, Android & Web)
- **Fixed low-contrast gray (`Neutral`) note card in Dark Mode & audited all colors for WCAG contrast:** Replaced the dark-gray `#2E303A` Neutral card (which blended into the `#23242B` canvas and `#2B2D36` pinned tray) with a luminous Scandinavian cool-mist card (`#D6DBE6` with `#181A22` ink, 11.1:1 vs canvas & 12.5:1 text contrast), brightened Dark Mode Salmon (`#F29372`), and tuned pale Light Mode pastels so every single note color achieves ≥ 7:1 primary text contrast in both themes.
- **Expanded palette from 10 to 15 note colors (clean 3×5 picker):** Added **Lilac**, **Lemon**, **Sage**, **Aqua**, and **Periwinkle** across Server sync whitelist, Android (`NoteColors.kt`), Web (`tokens.css` / `app.css` / `i18n.ts`), and the smart hue-family auto-color ring (14 vibrant auto-assigned colors + Neutral).

### Android & Web UI
- **Locking/unlocking (and pinning/recoloring) a note never updates its modified date:** `NoteEditorViewModel` now skips redundant `saveNote()` calls when no text edits occurred, `NoteRepository.saveNote()` / Web `handleSaveNoteContent` / Server `upsert` preserve `updated_at` whenever title and body are unchanged, so locking or unlocking an older note keeps its exact original timestamp and list order.
- **Consistent height-based card previews & fade-out on Home screen:** Replaced block-count truncation with a single unified visual max content height (`172 dp` grid / `124 dp` list on Android via a zero-flicker `Layout`, and `176 px` on Web), guaranteeing that every card with a fade-out is at the exact max card height and every card without a fade-out is strictly shorter with 100% of its text visible.

### Android
- **Fixed Shopping List jump/overlap glitch when dismissing keyboard with Back:** Suppressed `LazyColumn` item-placement spring animations strictly while the soft keyboard is animating open/closed so shopping items stay rigidly locked to the `+ Add item...` row with zero gap or overlapping frames, while keeping smooth spring animations for drag-and-drop and check-off.

---

## [1.1.2] — 2026-12-25

### Sync & Reliability (Server, Android & Web)
- **Eliminated remaining false conflict copies & prevented typed text from being pushed into conflict copies:**
  - **Server (`005_sync_conflict_hardening.sql`):** Tracks `content_version` and `last_edited_device` separately from metadata-only bumps (`set_color`, `set_pin`, `set_lock`), preventing false conflicts after metadata changes or sequential edits from the same device. On genuine two-device offline conflicts on unlocked notes, the newer edit now stays in the main note while the older revision is preserved in the conflict copy (zero data loss; locked notes remain immutable).
  - **Android:** Moved all `NoteRepository` and `ShoppingRepository` reads inside Room `withTransaction` blocks to eliminate version-regression races with `SyncEngine`, and made `NoteEditorViewModel` refresh clean synced updates in an already-open editor when no local edits are pending.
  - **Web App:** Mutations now read the authoritative latest `version` directly from IndexedDB (`getNoteById`), supersede duplicate outbox ops atomically, and `pull` skips overwriting notes with pending local mutations.

### Android & Web UI
- **Improved smart automatic note color picker:** Now remembers the last auto-assigned color persistently across note creations, rotates forward around an interleaved high-contrast palette, avoids visually similar hue families (`Rose`/`Salmon`/`Peach`, `Mint`/`Pistachio`, `Butter`/`Sand`) of the top unpinned neighbors, and brings the exact same smart auto-color logic to the Web App.
- **Fixed vertical alignment for checklist & numbered list text in the editor:** Aligned numbered list ordinals to the exact same baseline as the text input (`0 dp` top offset on Android & matched `1rem / 1.52` line-height on Web) and nudged Android checklist text down to `5 dp` top padding so text aligns optically with the checkbox icon.

---

## [1.1.1] — 2026-12-21

### Android
- **Removed gap below docked keyboard formatting bar:** Stopped `NoteEditorScreen`'s `Scaffold` from double-applying bottom navigation bar insets beneath `.imePadding()`, so the docked formatting bar (`B`, checklist, numbered list, hide keyboard) now sits flush directly on top of the soft keyboard with 0 dp gap.
- **Subtle bottom fade-out on truncated overview note cards:** `NoteCard` now detects both additional hidden lines (`hasMoreBlocks`) and visual text overflow on the last displayed block, gently fading the bottom edge into the card's pastel surface so users can immediately spot when a note holds more content.

### Web App
- **True 2-column staggered masonry layout in Notes Overview:** Replaced row-aligned CSS Grid with shortest-column masonry (`splitIntoMasonryColumns`), eliminating dead vertical space beneath shorter cards while preserving top-to-bottom sorted order.
- **Subtle bottom fade-out on truncated overview note cards:** Added a CSP-safe CSS fade-out gradient on truncated note previews (matching Android) and expanded paragraph preview clamping to 4 lines.

---

## [1.1.0] — 2026-12-20

### Android
- **Fixed false conflict copies during active editing:** `SyncEngine` now advances `baseVersion` on remaining queued edits whenever an in-flight push completes (and never clobbers newer local typing with an older server snapshot), eliminating self-conflicts from typing while syncing or changing color/pin alongside edits.
- **Fixed Backspace at the start of any line on Android soft keyboards:** Added a zero-width sentinel mechanism so pressing Backspace at column 0 of both empty and non-empty checklist, numbered, or paragraph lines reliably removes list prefixes or merges upward on Samsung Keyboard, Gboard, and SwiftKey.
- **Whole-note Select All & 1-tap Copy All:** Merged consecutive plain-text lines into a single multi-line editor field so Android's native *Select all* and cross-line drag selection span the entire note, plus added a 1-tap *Copy entire note* button in the editor top bar (also handy for checklists).
- **Non-overlapping docked keyboard formatting bar & top-bar color picker:** Replaced the floating bottom toolbar pill with a slim docked bar directly below the scroll area that only appears while the keyboard is open (never obscuring text while reading or typing), and turned the top-bar color dot into the 1-tap anchored color picker.
- **More compact overview note cards:** Capped overview card previews to 5 items / 4 paragraph lines in grid view (4 items / 3 lines in list view) so long notes stay tidy and scannable.

### Web App & Windows 11 PWA
- **Built-in Web App / Desktop PWA (`web/`):** Added a fast, offline-first React + TypeScript web client embedded directly inside Kluddra Server (`//go:embed`) — accessible on Windows 11, macOS, Linux, and mobile browsers via your Synology HTTPS domain or local LAN IP (`http://192.168.1.x:8420`), and installable as a standalone Windows 11 desktop app (PWA) with zero `.exe` setup.
- **Full Android feature & format parity:** Dual-pane desktop layout, all 10 calibrated pastel colors in Light & Dimmed Dark (`#23242B`) themes, elevated framed Pinned tray, block-based Markdown editor (checklists, numbered lists, `Ctrl+B` bold), read-only lock, 4-way sorting, full-text search (`Ctrl+K`), dedicated Shopping List with drag-and-drop reordering & Undo, Trash, JSON export, active device sessions, and Swedish/English UI.
- **Offline-first IndexedDB delta sync:** Caches notes and shopping items locally in IndexedDB and syncs via `/api/v1/sync` with outbox queuing and zero-data-loss conflict copies.

### Server
- **Embedded Web UI & HttpOnly Cookie Auth:** Added `server/internal/webui` static SPA serving with strict route-aware CSP (`default-src 'self'` on Web UI, `default-src 'none'` preserved on `/api/*`), plus backwards-compatible `HttpOnly; SameSite=Strict` rotating refresh cookies (`X-Kluddra-Auth-Mode: cookie`) so browser sessions never store refresh tokens in `localStorage`.
- **Multi-stage Docker build:** `server/Dockerfile` now compiles `web/` and embeds the production bundle into the same hardened `distroless:nonroot` multi-arch (`amd64`/`arm64`) image.

---

## [1.0.2] — 2026-12-17

### Android
- **New Expressive Cookie app icon:** Replaced the launcher icon (`ic_launcher`, adaptive foreground/background/monochrome, store `512×512`, Fastlane, SVG master, and PWA icon pack) with the new Material 3 Expressive 8-scallop Iris Purple cookie emblem on Kluddra's soft Lavender canvas with a white note card and mint checkmark badge.

### Deploy & Docs
- Refreshed `README.md` hero banner (`docs/brand/readme-hero.png`), status badges (`#674AB8` / `#23242B`), `1024×500` Feature Graphic, and phone store screenshots to match the new Expressive Cookie icon and elevated UI framing.

---

## [1.0.1] — 2026-12-16

### Android
- **Instant sign-out when server is offline/unreachable:** Signing out (both *Keep local copy* and *Clear all local data*) now clears the local session and Room database immediately (< 30 ms) and revokes the previous server token asynchronously in the background with a short 3-second timeout, preventing a 10-second freeze when the old server is offline.
- **Setup code auto-formatting:** The first-time setup code field now shows `KLUD-XXXX-XXXX-XXXX` placeholder, enables uppercase keyboard without autocorrect, and automatically formats typed or pasted `KLUD...` codes to uppercase with hyphens every 4 characters (`KLUD-XXXX-XXXX-XXXX`) while preserving cursor position (and leaving custom `KLUDDRA_ADMIN_SETUP_TOKEN` values untouched).
- **Subtle Light-theme note card borders:** Added a crisp `1 dp` subtle neutral-gray hairline around note cards in Light theme (especially on Lavender, Neutral white, and Sand cards that sit close to the `#ECE8F3` / `#E2DCEB` canvas) so every card edge reads cleanly at a glance.
- **New Fraggelabs "Open Frame" brand icon (Orange & Obsidian Black):** Replaced Android adaptive & legacy launcher icons (`mdpi`–`xxxhdpi`), `512×512` store icon, and `1024×500` Feature Graphic with the new minimalist abstract Orange & Black Open Frame icon system, plus added reusable SVG masters (`docs/brand/kluddra-icon.svg`, `docs/brand/fraggelabs-icon-template.svg`) and a complete iOS/Android PWA icon pack (`docs/brand/pwa-icons/`).
- **Elevated framing for Pinned notes & Shopping add input:** Replaced the sunken/recessed well styling on `PinnedNotesContainer` and `InlineAddShoppingItemRow` with softly elevated framed cards (`#F7F5FC` / `#2B2D36` and `#FAF8FE` / `#2E303A`) with subtle outward drop shadows and a tonal circular `+` badge on the shopping add row.

### Server
- **Forgiving generated setup code matching:** Auto-generated `KLUD-XXXX-XXXX-XXXX` one-time setup codes now accept both lowercase and omitted hyphens/spaces (still constant-time compared and 5-attempt lockout protected), while custom `KLUDDRA_ADMIN_SETUP_TOKEN` values remain strictly case-sensitive.

### Deploy & Docs
- Clarified optional `user:` UID:GID placeholder and YAML column alignment in `deploy/docker-compose.yml`.
- Added automated `.github/workflows/android-release.yml` workflow to build, verify, and publish a signed `kluddra-vX.Y.Z.apk` (+ `.sha256`) to GitHub Releases on every `v*.*.*` tag.
- Redesigned `README.md` in English with a custom 4×-supersampled Orange & Obsidian Open Frame hero banner (`docs/brand/readme-hero.png`), live CI/GHCR badges, 6-screenshot phone & tablet gallery, Mermaid architecture diagram, and full documentation index.

---

## [1.0.0] — 2026-11-28

### Initial Release
- Local-first Android notes & shopping list app (`app.kluddra.android`) with Material 3 Expressive design for phones and tablets, 10 note colors, checklists, numbered lists, pinning, read-only lock, full-text search, dates, 4-way sorting, and 11 European languages.
- Self-hosted Kluddra Server (`ghcr.io/fraggelabs/kluddra-server`) in Go + SQLite (WAL) with conflict-safe sync, encrypted session tokens, and multi-arch (`amd64`/`arm64`) distroless Docker image.
