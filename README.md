<div align="center">

<img src="docs/brand/readme-hero.png" alt="Kluddra — Your data. Your device. Your own cloud." width="100%" />

<br />

<p>
  <a href="https://apps.obtainium.imranr.dev/redirect?r=obtainium://add/https://github.com/fraggelabs/kluddra"><img src="docs/brand/badges/badge-obtainium.png" alt="Get it on Obtainium" height="48" /></a>
  <a href="https://gitlab.com/fdroid/fdroiddata/-/merge_requests/59591"><img src="docs/brand/badges/badge-fdroid.svg" alt="Get it on F-Droid (packaging in review)" height="48" /></a>
</p>
<p>
  <sub>Or download the signed APK directly from <a href="https://github.com/fraggelabs/kluddra/releases/latest"><b>GitHub Releases</b></a> &nbsp;·&nbsp; F-Droid packaging currently in review</sub>
</p>

[![Latest Release](https://img.shields.io/github/v/release/fraggelabs/kluddra?style=flat-square&label=Release&color=674AB8&labelColor=23242B)](https://github.com/fraggelabs/kluddra/releases/latest)
[![Android CI](https://img.shields.io/github/actions/workflow/status/fraggelabs/kluddra/android-ci.yml?branch=main&style=flat-square&label=Android%20CI&logo=android&logoColor=white&color=674AB8&labelColor=23242B)](https://github.com/fraggelabs/kluddra/actions/workflows/android-ci.yml)
[![Web CI](https://img.shields.io/github/actions/workflow/status/fraggelabs/kluddra/web-ci.yml?branch=main&style=flat-square&label=Web%20CI&logo=react&logoColor=white&color=674AB8&labelColor=23242B)](https://github.com/fraggelabs/kluddra/actions/workflows/web-ci.yml)
[![Server CI](https://img.shields.io/github/actions/workflow/status/fraggelabs/kluddra/server-ci.yml?branch=main&style=flat-square&label=Server%20CI&logo=go&logoColor=white&color=674AB8&labelColor=23242B)](https://github.com/fraggelabs/kluddra/actions/workflows/server-ci.yml)
[![Docker Image](https://img.shields.io/badge/GHCR-amd64%20%7C%20arm64-674AB8?style=flat-square&logo=docker&logoColor=white&labelColor=23242B)](https://github.com/fraggelabs/kluddra/pkgs/container/kluddra-server)
[![License](https://img.shields.io/badge/License-Apache%202.0-674AB8?style=flat-square&labelColor=23242B)](LICENSE)
[![FOSS](https://img.shields.io/badge/FOSS-Zero%20Trackers-23242B?style=flat-square&labelColor=674AB8)](docs/privacy-policy.md)

<p>
  <a href="#features">Features</a> &nbsp;·&nbsp;
  <a href="#screenshots">Screenshots</a> &nbsp;·&nbsp;
  <a href="#get-kluddra">Get Kluddra</a> &nbsp;·&nbsp;
  <a href="#quick-start-self-hosted-server">Self-Hosted Server</a> &nbsp;·&nbsp;
  <a href="#architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="#documentation">Documentation</a>
</p>

</div>

---

**Kluddra** is a fast, modern, open-source notes and shopping list suite — available as a native **Android app** and a **built-in Web App / Desktop PWA** (Windows 11, macOS, Linux & mobile browsers) — built with **Material 3 Expressive** design and uncompromising privacy. Use the Android app **100 % offline on your device** right away with zero accounts, zero ads, and zero telemetry, or run your own lightweight **Go + SQLite** Docker server for conflict-safe sync across your phone, tablet, and desktop web browser.

---

## Features

<table>
  <tr>
    <td width="33%" valign="top">
      <h3>📝 Notes Without Friction</h3>
      <ul>
        <li>Start writing immediately — titles are optional and auto-derived</li>
        <li>Checklists, numbered lists &amp; inline <strong>bold</strong> formatting</li>
        <li>10 calibrated pastel note colors for Light &amp; dimmed Dark themes</li>
        <li>Pin important notes &amp; lock read-only notes (enforced client + API)</li>
        <li>Instant local full-text search (Room FTS4), dates &amp; 4-way sorting</li>
        <li>Android share in/out &amp; full JSON / Markdown ZIP export</li>
      </ul>
    </td>
    <td width="33%" valign="top">
      <h3>🛒 Effortless Shopping List</h3>
      <ul>
        <li>Dedicated one-handed shopping tab built for quick grocery runs</li>
        <li>Instant inline item entry without modal dialogs</li>
        <li>Smooth drag-and-drop reordering</li>
        <li>Clear checked items or clear all with confirmation &amp; Undo</li>
        <li>Syncs seamlessly alongside your notes when connected</li>
      </ul>
    </td>
    <td width="33%" valign="top">
      <h3>🔒 Local-First &amp; Multi-Platform</h3>
      <ul>
        <li><strong>Android local-only mode:</strong> zero network calls, zero accounts required</li>
        <li><strong>Built-in Web App &amp; Windows 11 PWA:</strong> served directly from your Kluddra Server (HTTPS or local LAN IP) with offline IndexedDB cache &amp; <code>HttpOnly</code> cookie auth</li>
        <li><strong>Conflict-safe sync:</strong> server-sequenced deltas create conflict copies instead of silently overwriting edits</li>
        <li><strong>Adaptive layout:</strong> dual-pane desktop &amp; tablet UI + collapsible phone landscape header</li>
        <li><strong>100 % FOSS:</strong> no Google Play Services, no Firebase, no trackers, zero external CDNs</li>
      </ul>
    </td>
  </tr>
</table>

---

## Screenshots

### Phone (Light & Dimmed Dark)

<div align="center">
<table>
  <tr>
    <td align="center"><img src="docs/play-store-assets/screenshots/phone_01_notes_light.png" alt="Notes Light Theme" width="210" /><br /><sub><b>Notes · Light</b></sub></td>
    <td align="center"><img src="docs/play-store-assets/screenshots/phone_02_editor_palette_light.png" alt="Editor and Color Palette" width="210" /><br /><sub><b>Editor &amp; 10 Colors</b></sub></td>
    <td align="center"><img src="docs/play-store-assets/screenshots/phone_03_shopping_light.png" alt="Shopping List" width="210" /><br /><sub><b>Shopping List</b></sub></td>
    <td align="center"><img src="docs/play-store-assets/screenshots/phone_04_notes_dark.png" alt="Notes Dark Theme" width="210" /><br /><sub><b>Notes · Dimmed Dark</b></sub></td>
  </tr>
</table>
</div>

### 10" Tablet Dual-Pane (Adaptive Layout)

<div align="center">
<table>
  <tr>
    <td align="center"><img src="docs/play-store-assets/screenshots/tablet_01_dualpane_dark.png" alt="Tablet Dual-Pane Dark" width="430" /><br /><sub><b>Dual-Pane · Dimmed Dark</b></sub></td>
    <td align="center"><img src="docs/play-store-assets/screenshots/tablet_02_dualpane_light.png" alt="Tablet Dual-Pane Light" width="430" /><br /><sub><b>Dual-Pane · Light</b></sub></td>
  </tr>
</table>
</div>

### Desktop Web App & Windows 11 PWA (Built-In)

<div align="center">
<table>
  <tr>
    <td align="center"><img src="docs/play-store-assets/screenshots/web_desktop_dark.png" alt="Desktop Web App Dimmed Dark" width="430" /><br /><sub><b>Desktop Web App · Dimmed Dark</b></sub></td>
    <td align="center"><img src="docs/play-store-assets/screenshots/web_desktop_light.png" alt="Desktop Web App Light" width="430" /><br /><sub><b>Desktop Web App · Light</b></sub></td>
  </tr>
</table>
</div>

---

## Get Kluddra

### Android App (`app.kluddra.android`)

<p>
  <a href="https://apps.obtainium.imranr.dev/redirect?r=obtainium://add/https://github.com/fraggelabs/kluddra"><img src="docs/brand/badges/badge-obtainium.png" alt="Get it on Obtainium" height="46" /></a>
  <a href="https://gitlab.com/fdroid/fdroiddata/-/merge_requests/59591"><img src="docs/brand/badges/badge-fdroid.svg" alt="Get it on F-Droid (packaging in review)" height="46" /></a>
</p>

- **Obtainium & GitHub Releases:** Tap **Get it on Obtainium** for automatic updates straight from GitHub, or download the signed APK manually from [GitHub Releases](https://github.com/fraggelabs/kluddra/releases/latest).
- **F-Droid:** Packaging in review ([`fdroid/fdroiddata!59591`](https://gitlab.com/fdroid/fdroiddata/-/merge_requests/59591)). *(Note: GitHub APKs are signed with the Fraggelabs release key, while F-Droid signs its own builds — switching between the two requires reinstalling.)*
- **Build from source:** Requires JDK 17+ and Android SDK:
  ```bash
  cd android
  ./gradlew assembleRelease
  ```
- Works out of the box in **local-only mode** — no server required unless you want multi-device sync.

### Web App & Windows 11 PWA (Built-In)
No extra container or `.exe` installer needed — the offline-first **Kluddra Web App** is embedded directly inside the `kluddra-server` Docker image:
- Open your Kluddra Server URL in **Edge, Chrome, or Firefox** (works over both your **HTTPS reverse proxy** and local LAN `http://192.168.1.x:8420`) and sign in with your existing Kluddra account.
- On **Windows 11** (via HTTPS), click **Install app** in the browser address bar to pin Kluddra as a standalone desktop window in your Start Menu and Taskbar with automatic offline IndexedDB caching.

### Self-Hosted Server (`ghcr.io/fraggelabs/kluddra-server`)
Multi-arch (`linux/amd64` + `linux/arm64`) distroless non-root Docker image published on **GitHub Container Registry**:

```bash
docker pull ghcr.io/fraggelabs/kluddra-server:latest
```

---

## Quick Start (Self-Hosted Server)

Run Kluddra Server on a **Synology NAS**, **Raspberry Pi**, or any **Linux Docker host** in under a minute:

```bash
mkdir -p kluddra/data
# Grant write permissions to the container's default non-root UID (65532)
# (Or uncomment `user: "<UID>:<GID>"` in docker-compose.yml to use your own NAS/host user)
sudo chown -R 65532:65532 kluddra/data

curl -o kluddra/docker-compose.yml \
  https://raw.githubusercontent.com/fraggelabs/kluddra/main/deploy/docker-compose.yml

cd kluddra
docker compose up -d
docker compose logs kluddra
```

1. Copy the one-time setup code (`KLUD-XXXX-XXXX-XXXX`) printed in the server logs.
2. Put a reverse proxy with HTTPS in front of `127.0.0.1:8420` (see [Synology Guide](docs/install-synology.md) or [Reverse Proxy Guide](docs/reverse-proxy.md)).
3. Open **Kluddra** on Android → enter your HTTPS URL + setup code → create your account. Done!

---

## Architecture

```mermaid
flowchart LR
    Phone["Android Phone<br/>Room + FTS4 · Keystore AES-256"] -->|Optional HTTPS Sync| Proxy["Reverse Proxy<br/>Synology / Caddy / Nginx"]
    Tablet["Android Tablet<br/>Adaptive Dual-Pane UI"] -->|Optional HTTPS Sync| Proxy
    Desktop["Windows 11 / Desktop<br/>Built-in Web App & PWA · IndexedDB"] -->|Same-Origin HTTPS / LAN| Proxy
    Proxy -->|127.0.0.1:8420| Server["Kluddra Server<br/>Go · Distroless + Embedded Web UI"]
    Server --> DB[("SQLite WAL<br/>+ Automated Hot Backups")]
```

| Layer | Stack & Highlights |
| :--- | :--- |
| **Android App** (`android/`) | Kotlin, Jetpack Compose, Material 3 Expressive (`1.5.0`), Material 3 Adaptive (`1.2.0`), Room (`FTS4`), DataStore, Android Keystore `AES-256-GCM`, Ktor |
| **Web App / PWA** (`web/`) | React 19, TypeScript, Vite, IndexedDB offline cache + outbox delta sync, Service Worker app shell, `HttpOnly` SameSite=Strict cookie auth, zero external CDNs |
| **Server** (`server/`) | Go + SQLite (`WAL`), `//go:embed` Web UI, Argon2id passwords, rotating refresh tokens with reuse detection, rate limiting, `distroless:nonroot` (`read_only`, `cap_drop: ALL`) |
| **Brand & PWA Icons** (`docs/brand/`) | Material 3 Expressive Cookie vector SVG (`kluddra-icon.svg`) + Android/iOS PWA icon pack (`apple-touch-icon.png`, `icon-maskable-512.png`, `site.webmanifest`) |

---

## Documentation

| Guide | Description |
| :--- | :--- |
| [Docker Compose Installation](docs/install-docker-compose.md) | Generic Linux / Raspberry Pi / VPS setup |
| [Synology Container Manager Guide](docs/install-synology.md) | Step-by-step DSM 7.2+ + built-in Reverse Proxy (`127.0.0.1:8420`) |
| [Reverse Proxy & HTTPS](docs/reverse-proxy.md) | Caddy, Nginx, Traefik & Synology TLS + trusted proxy configuration |
| [Backup, Restore & Updates](docs/backup-and-restore.md) | Automated SQLite hot backups and safe container upgrades |
| [Security & Privacy Model](docs/security.md) | Threat model, token rotation, transport rules & container hardening |
| [Privacy Policy](docs/privacy-policy.md) | Bilingual (EN + SV) zero-tracking privacy policy |
| [F-Droid Packaging Guide](docs/fdroid-submission.md) | FOSS build metadata and release tag automation |
| [Changelog](CHANGELOG.md) | Release history and upcoming improvements |

---

## License

Kluddra is open-source software licensed under the **[Apache License 2.0](LICENSE)**.
