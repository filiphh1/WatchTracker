# WatchTracker

![WatchTracker — every show, every episode, on your own server](website/assets/banner.png)

Self-hostable tracker for the movies and TV shows you have **watched**, are **watching**, and want to watch — down to
single episodes, with upcoming-release countdowns, notifications and real-time sync across your devices. Installs on a
phone's Home Screen like a native app (Progressive Web App), and runs happily on a Raspberry Pi next to Home Assistant.

**Website:** <https://filiphh1.github.io/WatchTracker/>

<p align="center">
  <img src="website/assets/iphone-watchlist.webp" width="190" alt="Shows watch list on a phone" />
  <img src="website/assets/iphone-episodes.webp" width="190" alt="Episode ticks on a phone" />
  <img src="website/assets/iphone-upcoming.webp" width="190" alt="Upcoming with countdown on a phone" />
  <img src="website/assets/iphone-sheet-show.webp" width="190" alt="Show page over the list on a phone" />
</p>
<p align="center">
  <img src="website/assets/mac-home.webp" width="770" alt="Home with recommendations on a laptop" />
</p>

## Features

| | |
| --- | --- |
| **Accounts** | Register with e-mail confirmation, log in with username or e-mail, stay logged in, reset a forgotten password by e-mail |
| **Catalogue** | Search all movies and shows (TMDB), detail page with rating, trailer and franchise |
| **Lists** | Watch List / Watched / Upcoming for shows and movies; swipe to delete with undo |
| **Episodes** | Tick episodes or whole seasons; a show is *watched* when every aired episode is ticked, and moves back when a new one airs |
| **Real-time sync** | A change on the phone appears on the laptop within a second |
| **Profile picture** | Validated, resized, metadata removed, visible only to you |
| **Notifications** | Push notifications on new episodes and releases (also iPhone Home Screen apps), weekly e-mail digest |
| **Recommendations** | Based on what you watch, in the languages you watch |
| **Import / export** | CSV with episode progress |
| **Universes** | Your own groups of related shows and movies, cross-linked on every member's page |
| **Private by design** | Your data stays on your server; nightly database copies; no tracking, no ads |

## Quick start (Docker)

You need a free [TMDB API key](https://www.themoviedb.org/settings/api) and an e-mail account to send from.

```bash
docker pull ghcr.io/filiphh1/watchtracker      # download the app (ready-made image)
mkdir -p data && sudo chown 1000:1000 data
# create .env with your settings — see docs/INSTALL.md
docker run -d --name watchtracker --restart unless-stopped -p 3444:3444 \
  --env-file .env -v "$PWD/data:/data" ghcr.io/filiphh1/watchtracker
```

Phones need HTTPS to install the app and receive notifications. The [installation guide](docs/INSTALL.md) walks through
everything, including a **step-by-step Raspberry Pi / Home Assistant OS setup** with your own certificate.

## Documentation

| Document | What it contains |
| --- | --- |
| [Installation](docs/INSTALL.md) | Raspberry Pi / Home Assistant OS, any Docker host, development, e-mail settings |
| [User manual](docs/USER_MANUAL.md) | How to use every feature |
| [API reference](docs/API.md) | Every endpoint, with rules and errors |
| [Diagrams](docs/diagrams.md) | Use cases, architecture and design patterns, deployment, data model, sequences |

## Technology

React 19 + TypeScript + Vite + React Router + TanStack Query · Node.js 24 + Express 5 + TypeScript · SQLite
(better-sqlite3) with versioned migrations · Socket.IO · Nodemailer · web-push · multer + sharp · node-cron · zod ·
Docker (multi-stage, x86-64 and ARM64).

## Development

Requirements: **Node.js 24**, Docker (for Mailpit, a mail catcher).

```bash
npm install
cp .env.example .env        # then fill it in (never commit it)
docker compose up -d        # Mailpit: e-mails appear at http://localhost:8025
npm run dev                 # app + API + hot reload on http://localhost:3444
```

| Command | What it does |
| --- | --- |
| `npm run lint` / `npm run format` | ESLint / Prettier |
| `npm run typecheck` | TypeScript checks |
| `npm run build` then `npm start` | production build and start |

## Data source

This product uses the TMDB API but is not endorsed or certified by TMDB.

## License

[PolyForm Noncommercial 1.0.0](LICENSE) — free to use, change and share for personal and other noncommercial
purposes (yourself, your family, study, hobby projects, charities, schools). **Commercial use is not allowed**: you may
not use this code, in whole or in part, in a paid app, website or service, or in any other product sold for money.
For a commercial license, open an issue on GitHub.
