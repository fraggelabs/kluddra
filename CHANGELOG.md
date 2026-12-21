# Changelog

All notable changes to **Kluddra** are documented in this file.
Each tagged release (`vX.Y.Z`) automatically publishes a signed Android APK on GitHub Releases and a multi-arch (`amd64`/`arm64`) Docker server image on GHCR.

## [Unreleased]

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
