<div align="center">

<img src="client/public/habits.svg" alt="Habits logo" width="88" height="88">

# Habits

**A private, self-hosted habit tracker. Habit names are end-to-end encrypted, so the server only ever stores ciphertext.**

[![Release](https://img.shields.io/github/v/release/lachlan443/habits)](https://github.com/lachlan443/habits/releases/latest)
[![Build](https://github.com/lachlan443/habits/actions/workflows/build.yml/badge.svg)](https://github.com/lachlan443/habits/actions/workflows/build.yml)
[![CodeQL](https://github.com/lachlan443/habits/actions/workflows/codeql.yml/badge.svg)](https://github.com/lachlan443/habits/actions/workflows/codeql.yml)
[![Docker Pulls](https://img.shields.io/docker/pulls/lachlan443/habits)](https://hub.docker.com/r/lachlan443/habits)
[![Image Size](https://img.shields.io/docker/image-size/lachlan443/habits/latest)](https://hub.docker.com/r/lachlan443/habits)
[![License](https://img.shields.io/github/license/lachlan443/habits)](LICENSE)

<img src="docs/screenshots/phones.png" alt="Phone screens: Today, This week, Progress and a habit's history" width="100%">

<img src="docs/screenshots/desktop.png" alt="Desktop board: a grid of habits by day" width="100%">

</div>

## Features

- Track daily habits with visual calendar grid
- Custom frequency support (specific days of week)
- Mark habits as completed or skipped
- Streak tracking (current and longest streaks)
- Completion rate statistics
- Color-coded habits
- Phone layout: bottom tabs (Habits, Progress, You) with a Day / Week toggle on the board
- Installable on your home screen (PWA), with optional Face ID / Touch ID unlock
- Archive and delete habits
- End-to-end encrypted habit names: the server stores only ciphertext and cannot read user data without their password

## Quick start

```bash
docker run -d --name habits \
  -p 7160:7160 \
  -v ./habits-data:/config \
  --restart unless-stopped \
  lachlan443/habits:latest
```

Then put it behind HTTPS (see [Requirements](#requirements)) and open it. Everything is stored in the mounted `/config` folder. A Compose file is in [`docker-compose.yml`](docker-compose.yml), and all settings are under [Environment Variables](#environment-variables).

## Security

- **End-to-end encrypted habit names.** Names are encrypted in your browser with AES-256-GCM before they're sent. The key is unlocked with your password (PBKDF2, 600k iterations) and never reaches the server, so a database leak or a nosy admin sees only ciphertext.
- **No tracking, no third parties.** The app makes no outside requests.
- **Hardened sessions.** HttpOnly, SameSite=Strict cookies, bcrypt password hashes and rate-limited login.

See [Encryption Model](#encryption-model) below and [ARCHITECTURE.md](ARCHITECTURE.md) for the full design. To report a vulnerability, please open a [private security advisory](https://github.com/lachlan443/habits/security/advisories/new) instead of a public issue.

## Tech Stack

- **Backend**: Express.js (Node.js 22+) with SQLite
- **Frontend**: React + Vite + Tailwind CSS v4
- **Authentication**: Session cookies (HttpOnly, SameSite=Strict) with bcrypt
- **Encryption**: AES-256-GCM with independent master key, PBKDF2 key derivation (600k iterations), all crypto client-side

## Requirements

This app uses the [Web Crypto API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API) for client-side encryption, which browsers only expose in [secure contexts](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts). The app **will not work over plain HTTP unless accessed via `localhost`**.

For production deployments the app must be served over HTTPS. The recommended approach is a reverse proxy like [Traefik](https://traefik.io) with automatic TLS certificate provisioning.

## Development Setup

### Prerequisites
- Node.js 22+
- npm

### Running Locally

```bash
npm run dev
```

This installs all dependencies (root and client), then starts both servers concurrently:
- **Frontend**: http://localhost:3000 — open this in your browser
- **Backend**: http://localhost:7161 — API only, do not open directly

The frontend Vite dev server proxies all `/api` requests to the backend. A dev user is seeded automatically on first run: **username: `admin`, password: `password`**.

## Docker Deployment

```bash
docker compose up -d
```

The `docker-compose.yml` builds the image, mounts a host folder to `/config` (edit the path to suit), exposes port 7160 and auto-restarts unless stopped. To use the published image instead, replace `build:` with `image: lachlan443/habits:latest`.

### Local Docker Testing

The production image runs with `NODE_ENV=production`, which sets the `Secure` flag on session cookies. Browsers won't send Secure cookies over plain HTTP, so the session will appear to work after login but all subsequent requests will get a 401.

To test locally, override `NODE_ENV` at runtime:

```bash
docker build -t habits-test .
docker run --rm -p 7161:7160 -e NODE_ENV=development habits-test
```

Then open `http://localhost:7161`. This disables the Secure cookie flag for the local session while leaving all other production behaviour intact.

### Data Persistence

All data is stored in `/config`:
- `/config/habits.db` — SQLite database (habit names stored as encrypted blobs)
- `/config/sessions.db` — Session store
- `/config/session_secret.txt` — Session signing secret (auto-generated on first run)

Back up or migrate by copying the `/config` directory.

The container starts as root only long enough to fix ownership of `/config`, then runs the app as the unprivileged `node` user (UID/GID 1000). Existing deployments with root-owned data keep working without any manual `chown`. If ownership can't be changed (read-only or root-squashed mount) or `node` can't read a custom `SESSION_SECRET_FILE`, it keeps running as root like earlier versions. To run fully non-root (for example Kubernetes `runAsNonRoot` or `docker run --user 1000:1000 --read-only`), start the container as that user and make sure `/config` is writable by it; `/config` is declared as a `VOLUME`, so a writable anonymous volume is created if you don't mount one.

### Kubernetes: replicated Postgres (optional)

[`k8s/postgres/`](k8s/postgres/README.md) contains optional CloudNativePG manifests for a 3-instance Postgres cluster with a PgBouncer pooler and S3 backups, plus how to give the app a `DATABASE_URL`. This is opt-in work in progress (#83): SQLite in `/config` stays the default and nothing changes for existing deployments.
### Graceful Shutdown

On `SIGTERM` (`docker stop`, Kubernetes pod termination) or `SIGINT` the server stops accepting new connections, lets in-flight requests finish, closes the database and exits with code 0. If that takes longer than 10 seconds it exits with code 1 anyway. Docker's default stop timeout is also 10 seconds, so if you have unusually slow requests, give the container a little longer (`docker stop -t 15`, `stop_grace_period` in Compose, or `terminationGracePeriodSeconds` in Kubernetes, whose default is 30).

## Encryption Model

Each user has a random master key generated at signup. The master key is encrypted with a key derived from their password (PBKDF2) and stored server-side — the server never sees the master key itself. Habit names are encrypted client-side with the master key before being sent to the server.

Password changes re-wrap the master key with the new password — existing habits are never re-encrypted and no data is lost.

## Install as an app

Habits can be installed to your home screen and opens full screen like a native app. After the first visit the app itself (not your data) is stored on the device by a service worker, so it opens straight away without waiting on the server. Your habits still load from the server: offline use of your data is planned (see [PWA.md](PWA.md)).

- **No connection:** the app opens and says you're offline, then loads your habits as soon as you're back online. It never logs you out because the server couldn't be reached.
- **Server down:** screens say "Can't reach the server" with a Retry button instead of showing an empty board, and a check-in that doesn't save is undone on screen with a message.
- **Updates:** after you upgrade the Docker image, the app downloads the new version in the background. It switches over the next time the app is opened or has been in the background for a few minutes; if it stays open, an **Update available · Reload** button appears. Nothing to configure.

- **iPhone / iPad:** open Habits in Safari, tap Share → **Add to Home Screen**.
- **Android / desktop Chrome or Edge:** use the install icon in the address bar or **Install app** in the menu. This needs HTTPS.

The installed app remembers your unlock on that device, so it opens without your password until you log out (the login itself still lasts 7 days). A normal browser tab works as before: closing the tab locks it.

### Face ID unlock (optional)

In **Settings → Face ID unlock** you can unlock with Face ID / Touch ID instead of your password. Your password always works as a fallback.

- **Key protection (iOS 18+, recent Android and macOS):** the encryption key stored on the device can only be unlocked with Face ID.
- **Lock only (e.g. iOS 17):** Face ID guards opening the app, but the key is still stored on the device. Settings shows which one you have. After updating iOS, turn Face ID off and on again to get key protection.
- Needs HTTPS (or `localhost`); the option is hidden on plain-HTTP addresses.
- Logging out removes the stored key. The passkey may stay in your keychain, but it is useless on its own and can be deleted in your password settings.

See [ARCHITECTURE.md](ARCHITECTURE.md#per-device-unlock-installed-app-and-face-id) for details.

## Usage

### Creating Habits

1. Click "+ New Habit"
2. Enter a name, choose a color, and set frequency (daily or specific days)

### Tracking

- **Click empty square** — mark complete
- **Click completed square** — cycle to skipped or undo

### Viewing Statistics

Click any habit name to see current streak, longest streak, total completions, and completion rate.

### Managing Habits

Click "⋯" next to a habit to edit, archive, or delete it.

### On a phone

Below 640px wide the app switches to a phone layout; wider screens keep the grid above.

- **Habits** has a **Day / Week** toggle. Day is a checklist for one day with a strip of the last week to switch days, and **Skip rest of day** marks everything still open as skipped. Week shows each habit's seven days.
- Tap a circle to cycle done, skipped and clear. Skipped days keep a streak going without adding to it.
- Tap a habit's name to open its history (month or year, streaks, edit, archive or restore). Screens below a tab have a back button.
- **Progress** shows a month calendar or the last 12 months, for all habits or one. Tap a day to open it on the board.
- **You** holds archived habits, and one screen each for username, timezone, password, Face ID (when the device supports it) and deleting the account.

## API

### Auth
- `POST /api/auth/signup`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /api/auth/key` — returns encrypted master key + salt for client-side decryption
- `PUT /api/auth/username`
- `PUT /api/auth/timezone`
- `PUT /api/auth/password`
- `DELETE /api/auth/account`

### Habits
- `GET /api/habits`
- `POST /api/habits`
- `GET /api/habits/:id`
- `PUT /api/habits/:id`
- `DELETE /api/habits/:id`
- `GET /api/habits/:id/stats`

### Completions
- `GET /api/completions`
- `POST /api/completions`
- `DELETE /api/completions/by-date`

## Load Testing

`loadtest/habits.js` is a [k6](https://k6.io) script covering signup/login, listing habits, marking completions and fetching stats, with thresholds of p95 < 500 ms and < 1% errors.

```bash
k6 run loadtest/habits.js                                   # ramp profile
k6 run -e PROFILE=spike -e PEAK_VUS=10 loadtest/habits.js   # spike profile
k6 run -e BASE_URL=http://localhost:7161 loadtest/habits.js
```

PBKDF2 runs in the browser, so the server load is bcrypt login plus API/DB work. Auth endpoints are rate limited (20 per 15 minutes per IP), so keep `PEAK_VUS` under 19 and restart the server between runs.

## Releases

The version lives in the root `package.json` and is shown in Settings. To release, from an up-to-date `main`:

```bash
npm version minor   # or patch / major
```

This bumps `package.json` and `package-lock.json`, commits, tags `vX.Y.Z` and pushes. Pushing the tag builds and pushes the Docker image, then creates a GitHub release with notes generated from the PRs merged since the previous tag. The Docker workflow refuses to publish if the tag doesn't match `package.json`, so don't tag by hand.

PRs are grouped by label (Breaking Changes, Features, Bug Fixes, Documentation, Maintenance; see `.github/release.yml`). The label is added from the conventional-commit PR title (`feat:` → Features, `fix:` → Bug Fixes, `feat!:` → Breaking Changes, ...), and the PR Label check fails if a PR has no category. Tags with a `-` (e.g. `v3.0.0-rc.1`) become pre-releases.

## Environment Variables

- `NODE_ENV` — production/development
- `PORT` — server port (default: 7160)
- `DB_PATH` — SQLite database path (default: /config/habits.db)
- `SESSION_SECRET` — session signing secret. If set, it is used as-is and no secret file is read or written (use this for Kubernetes/Secrets; no `/config` volume needed for the secret)
- `SESSION_SECRET_FILE` — path to session secret file, used only when `SESSION_SECRET` is unset (default: /config/session_secret.txt, auto-generated on first run)
- `DATABASE_URL` — optional, experimental. Postgres connection string for the database adapter (`src/db/adapter.js`). Unset by default, which keeps SQLite at `DB_PATH`. The app's queries do not use Postgres yet (HA / Kubernetes work, #83); for development run `docker compose --profile postgres up -d postgres`.
- `LOG_FORMAT` — request log format: `json` (default, one JSON line per request with `ts`, `request_id`, `method`, `route`, `status`, `duration_ms`) or `text` (readable, for local development). Bodies, cookies, headers and query strings are never logged. An incoming `X-Request-Id` is reused, otherwise one is generated, and it is returned in the `X-Request-Id` response header.
- `METRICS_ENABLED` — set to `true` to expose Prometheus metrics at `GET /metrics` (default: off, route not registered). Includes default Node.js metrics and `http_request_duration_seconds` labelled by method, route pattern and status code.
- `METRICS_TOKEN` — bearer token required for `/metrics` when enabled (`Authorization: Bearer <token>`). Use a Kubernetes Secret. If unset, a token is generated into `METRICS_TOKEN_FILE` on first start.
- `METRICS_TOKEN_FILE` — path to the metrics token file, used only when `METRICS_TOKEN` is unset (default: /config/metrics_token.txt)
- `VITE_API_URL` — build-time API base URL for the frontend (default: /api)

## License

[AGPL-3.0](LICENSE). You can use, modify and self-host Habits freely. If you run a modified version for other people over a network, you must make your source code available to them.
