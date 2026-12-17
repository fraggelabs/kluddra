# Changelog

All notable changes to **Kluddra** are documented in this file.
Each tagged release (`vX.Y.Z`) automatically publishes a signed Android APK on GitHub Releases and a multi-arch (`amd64`/`arm64`) Docker server image on GHCR.

## [Unreleased]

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
