# WatchTracker

Self-hostable tracker for the movies and TV shows you have **watched**, are **watching**, and want to watch — down to single episodes, with upcoming-release countdowns, notifications and real-time sync across your devices. Installable on a phone's Home Screen as a Progressive Web App.

## Features

| | |
| --- | --- |
| **Accounts** | Register with e-mail confirmation, log in with username or e-mail, stay logged in, reset a forgotten password by e-mail |
| **Catalogue** | Search all movies and shows (TMDB), detail page with rating, trailer and franchise |
| **Lists** | Watch List / Watched / Upcoming for shows and movies; swipe to delete with undo |
| **Episodes** | Tick episodes or whole seasons; a show is *watched* when every aired episode is ticked, and moves back when a new one airs |
| **Real-time sync** | A change on the phone appears on the laptop within a second (Socket.IO) |
| **Pictures** | Profile picture, own covers for titles and universes — validated, resized, metadata removed, private |
| **Notifications** | Web Push on new episodes and releases (also iPhone Home Screen apps), weekly e-mail digest |
| **Recommendations** | Based on what you watch, in the languages you watch |
| **Import / export** | CSV with episode progress |
| **Universes** | Your own groups of related shows and movies, cross-linked on every member's page |

## Documentation

| Document | What it contains |
| --- | --- |
| [User manual](docs/USER_MANUAL.md) | How to use every feature |
| [Installation](docs/INSTALL.md) | Raspberry Pi / Home Assistant OS, any Docker host, development, e-mail settings |
| [API reference](docs/API.md) | Every endpoint, with rules and errors |
| [Diagrams](docs/diagrams.md) | Use cases, architecture and design patterns, deployment, data model, sequences |

## Technology

React 19 + TypeScript + Vite + React Router + TanStack Query · Node.js 24 + Express 5 + TypeScript · SQLite
(better-sqlite3) with versioned migrations · Socket.IO · Nodemailer · web-push · multer + sharp · node-cron · zod ·
Docker (multi-stage, ARM64 for Raspberry Pi).

## Development quick start

Requirements: **Node.js 24**, Docker (for Mailpit, the development mail catcher).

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

**Deployment** (Docker, Raspberry Pi / Home Assistant OS, reverse proxy, e-mail settings): [docs/INSTALL.md](docs/INSTALL.md).

## Data source

This product uses the TMDB API but is not endorsed or certified by TMDB.

## License

[PolyForm Noncommercial 1.0.0](LICENSE) — free to use, change and share for personal and other noncommercial
purposes (yourself, your family, study, hobby projects, charities, schools). **Commercial use is not allowed**: you may
not use this code, in whole or in part, in a paid app, website or service, or in any other product sold for money.
For a commercial license, open an issue on GitHub.
