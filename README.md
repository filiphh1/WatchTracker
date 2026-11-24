# WatchTracker

Self-hostable tracker for the movies and TV shows you have **watched**, are **watching**, and want to watch — down to single episodes, with upcoming-release countdowns, notifications and real-time sync across your devices. Installable on a phone's Home Screen as a Progressive Web App.

## Documentation

| Document | What it contains |
| --- | --- |
| [Installation](docs/INSTALL.md) | Docker, Raspberry Pi / Home Assistant OS, development |
| [API reference](docs/API.md) | Every endpoint, with rules and errors |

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
