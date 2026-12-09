# WatchTracker — REST API

Base URL: the address of your installation, e.g. `http://localhost:3444` (development) or `https://<pi>:3444`.
Bodies and replies are JSON unless stated otherwise.

## Conventions

* **Authentication:** `POST /api/auth/login` sets the `wt_session` cookie (HttpOnly, SameSite=Lax, Secure over HTTPS, 1 year,
  extended while you use the app). Browsers send it automatically. Routes marked 🔒 answer `401` without it.
* **Ownership:** 🔒 routes only ever read or change the logged-in user's own data. Something that belongs to another
  user answers `404`, exactly like something that does not exist.
* **Errors:** `{"error": "message", "code": "MACHINE_CODE", "fields": {"field": "message"}}` — `fields` only for
  validation errors.

| Status | Meaning |
| --- | --- |
| 400 | invalid input (`fields` says which) |
| 401 | not logged in, wrong credentials, or wrong current password (`WRONG_PASSWORD`) |
| 403 | refused: sign-up disabled (`SIGNUP_DISABLED`), e-mail not verified (`EMAIL_NOT_VERIFIED`), cross-site request |
| 404 | not found (or not yours) |
| 409 | conflict, e.g. username or e-mail already used |
| 429 | rate limit reached (`RATE_LIMITED`) — wait and retry |

* **Cross-site protection:** state-changing requests (`POST`, `PATCH`, `DELETE`) that a browser marks as coming from
  another site (`Origin` / `Sec-Fetch-Site`) are refused with `403`.

## Health

| Route | Reply |
| --- | --- |
| `GET /health` | `{"ok": true, "version": "0.1.0"}` — no login; used by the Docker health check |

## Authentication

| Route | Body | Success | Errors |
| --- | --- | --- | --- |
| `POST /api/auth/register` | `{username, email, password}` | `201 {user}` (unverified) | 400, 403 `SIGNUP_DISABLED`, 409, 429 (10/hour/IP) |
| `POST /api/auth/login` | `{login, password}` — `login` = username **or** e-mail | `200 {user}` + cookie | 401, 403 `EMAIL_NOT_VERIFIED`, 429 (10 failed/15 min/IP) |
| `POST /api/auth/logout` | — | `204`, session deleted on the server | — |
| `GET /api/auth/me` 🔒 | — | `200 {user}` | 401 |
| `POST /api/auth/verify-email` | `{token}` from the e-mail link `/verify-email?token=…` | `200 {user}` (verified) | 400 `INVALID_TOKEN` (unknown, used or older than 48 h) |
| `POST /api/auth/resend-verification` | `{login}` | `202` — always the same reply | 429 |
| `POST /api/auth/forgot-password` | `{email}` | `202` — always the same reply, whether or not the address exists | 400, 429 |
| `POST /api/auth/reset-password` | `{token, password}` from the link `/reset-password?token=…` | `204` — **all devices are logged out**; the e-mail counts as verified | 400 `INVALID_TOKEN` (unknown, used or older than 1 h) |

Rules: username 3–30 characters (letters, digits, `.`, `-`, `_`), unique ignoring case; e-mail unique ignoring case;
password 8 characters to 72 bytes.

**E-mails sent on events:** registration → verification link (48 h); `resend-verification` → a new link (older links stop
working); `forgot-password` → reset link (1 h, single use); e-mail change → verification link to the new address and a
warning to the old one. E-mails are sent in the background; if the mail server is down the request still succeeds and
the error is logged. Rate limit for every route that sends e-mail: 10 per hour per IP (shared).

`user` = `{id, username, email, emailVerified, createdAt}` — never the password hash.

## Account 🔒 (Profile → Account)

| Route | Body | Success | Errors |
| --- | --- | --- | --- |
| `PATCH /api/account/username` | `{username, currentPassword}` | `200 {user}` | 400, 401 `WRONG_PASSWORD`, 409 |
| `PATCH /api/account/email` | `{email, currentPassword}` | `200 {user}` — the new address is unverified (the current session stays; the next login needs verification) | 400, 401, 409 |
| `PATCH /api/account/password` | `{currentPassword, newPassword}` | `204` — **other devices are logged out**, this one stays | 400, 401 |

## Catalogue 🔒

All catalogue data comes from TMDB **through the server** (the browser never talks to TMDB except to load poster images
from `https://image.tmdb.org`). Responses are cached on the server (search 6 h, details and seasons 12 h, collections
7 days); at most 6 TMDB requests run at once; each has a 10 s timeout and one retry on 429/5xx.
Limit: 120 requests per minute per user.

| Route | Reply |
| --- | --- |
| `GET /api/catalog/search?q=text&page=1` | `{page, totalPages, results: [TitleSummary]}` — movies and shows only |
| `GET /api/catalog/title/:mediaType/:tmdbId` | `TitleDetails` (`mediaType` = `movie` or `tv`) |
| `GET /api/catalog/tv/:tmdbId/season/:n` | `Season` with its episodes (`n` ≥ 1; specials are not offered) |
| `GET /api/catalog/tv/:tmdbId/seasons` | `[Season]` — every season with episodes in one call |
| `GET /api/catalog/collection/:id` | `{id, name, parts: [{tmdbId, title, posterPath, releaseDate}]}` oldest first |

* `TitleSummary` = `{tmdbId, mediaType, title, year, posterPath, overview, genreIds, originalLanguage, rating}`
* `TitleDetails` = `TitleSummary` + `{backdropPath, releaseDate, genres, runtime, trailerKey, status, collection, seasons,
  nextEpisode, lastEpisode}`. Trailer: `https://www.youtube.com/watch?v={trailerKey}`. Posters:
  `https://image.tmdb.org/t/p/w342{posterPath}`.
* Errors: `404` unknown title · `502 TMDB_UNAVAILABLE` (TMDB slow/down) · `503 TMDB_NOT_CONFIGURED` (no or invalid key).
* TMDB credential: either the 32-character v3 **API Key** or the long v4 **API Read Access Token** works in `TMDB_API_KEY`.

## Tracking 🔒

A tracked title is identified by **(user, `tmdbId`, `mediaType`)** — TMDB movie and show ids overlap. `:id` below is
WatchTracker's own id from the replies, not the TMDB id. Every `:id` route answers `404` for items of other users.

| Route | Body | Reply |
| --- | --- | --- |
| `GET /api/tracking?mediaType=&status=` | — | `[TrackedItem]` — Watched: most recently **finished** first; Watch List: most recently added first |
| `GET /api/tracking/lookup/:mediaType/:tmdbId` | — | `{item: TrackedItem \| null}` (detail page state) |
| `POST /api/tracking` | `{tmdbId, mediaType, status?}` (`status` only for movies, e.g. to undo a removal) | `201 TrackedItem` (Watch List by default) · 404 unknown title · 409 already tracked · 502 TMDB down |
| `GET /api/tracking/:id` | — | `TrackedItem` |
| `PATCH /api/tracking/:id` | `{status: "watched" \| "watchlist"}` | `TrackedItem`. Movies: status set directly. **Shows: "watched" ticks every aired episode, "watchlist" clears all ticks** (so the undo sticks). `watchedAt` is set when finished and cleared when not |
| `DELETE /api/tracking/:id` | — | `204` — also deletes the episode progress |

`TrackedItem` = `{id, tmdbId, mediaType, title, posterPath, status, addedAt, watchedAt, genreIds, originalLanguage}`,
plus for shows in lists `remaining` (aired episodes not ticked; `null` if TMDB could not be reached) and `nextEpisode`.
The shows Watch List starts with the show whose episode was ticked most recently, then the rest by `remaining`, fewest
first. Listing shows re-checks their status first.
Title, poster, genres and language are always taken from TMDB by the server; anything else in the request body is ignored.

## Episodes 🔒

**Rule:** an episode has *aired* when its air date is on or before today **in the server's `TZ`**; specials (season 0)
never count. A show is **watched ⇔ at least one episode has aired and every aired episode is ticked**. The status is
re-checked after every change, whenever lists are shown, and by the daily job.

| Route | Body | Reply |
| --- | --- | --- |
| `GET /api/tracking/:id/episodes` | — | `EpisodesResponse` — all seasons and episodes with tick state, in one call |
| `PUT /api/tracking/:id/seasons/:s/episodes/:e` | `{watched: boolean}` | `EpisodesResponse` · 400 not aired yet · 404 no such episode |
| `PUT /api/tracking/:id/seasons/:s` | `{watched: boolean}` | `EpisodesResponse` — ticks the season's **aired** episodes, or unticks the whole season |

`EpisodesResponse` = `{item: TrackedItem, progress: {status, airedCount, watchedCount, remaining, nextEpisode},
seasons: [{seasonNumber, name, airedCount, watchedCount, episodes: [{episodeNumber, name, airDate, runtime, overview,
aired, watched}]}]}`. Shows only (a movie answers 400).

## Upcoming and notifications 🔒

| Route | Body | Reply |
| --- | --- | --- |
| `GET /api/tracking/upcoming` | — | `{shows: [{item, episode, daysUntil}], movies: [{item, releaseDate, daysUntil}]}` — every tracked show (watched or not) with an episode dated today or later; watch-list movies releasing today or later; soonest first |
| `GET /api/push/vapid-public-key` | — | `{publicKey}` · 503 `PUSH_NOT_CONFIGURED` without VAPID keys |
| `POST /api/push/subscriptions` | browser `PushSubscription.toJSON()`: `{endpoint, keys: {p256dh, auth}}` | `201` · 400 if the endpoint is not a known push service (Apple, Google, Mozilla, Microsoft) |
| `DELETE /api/push/subscriptions` | `{endpoint}` | `204` — only your own device |
| `POST /api/push/test` | — | `{delivered}` — a test to your own devices only |
| `GET /api/push/settings` | — | `{episodes, releases, sequels, weeklyDigest, devices, pushAvailable}` |
| `PATCH /api/push/settings` | any of `{episodes, releases, sequels, weeklyDigest}` (booleans) | the settings |

**When notifications are sent.** A scheduled job runs every 10 minutes (in `TZ`) and 30 s after start-up, but sends
only between 09:00 and 21:00. For each user with a device it sends *"New episode: Title — S2E4 · Name"* for a tracked
show's episode that aired today or in the last 2 days (catch-up after downtime), and *"Now released: Title"* for a
watch-list movie — but never for something dated before the title was added. With `sequels` on, the TMDB collection
of every tracked movie is checked: the first check only records its films (`collection_parts`); a film that appears
later is announced as *"New in <collection>"*, and an untracked film of it that comes out as *"Out now: Title"*. These
carry `add: {mediaType, tmdbId}` and open `/title/movie/<id>?add=1`; the service worker shows an **Add to Watch List**
action where the browser supports it (not on iOS), and the page asks instead. Today's events each wait for their own
fixed random minute of the day between 09:00 and 21:00 (`sendMinute(user, event, day)`); older ones go out at once. Each event is recorded in `notified_events` **before** sending, so it goes out once
at most; if no device could be reached the record is removed and the next run tries again. Devices the push service
reports as gone (404/410) are deleted. Every night at 03:30 all shows are re-checked (status rule) and old data is
cleaned up.

**Weekly digest (e-mail).** With `weeklyDigest` on, a verified user gets *"Coming up this week on WatchTracker"* with the
episodes and releases of the next 7 days — on Monday 08:00 (`TZ`), or at the next start-up if the server was down. Once
per ISO week at most (`digest:2026-W45` in `notified_events`), never empty; retried if the mail server failed.

## Recommendations 🔒

| Route | Reply |
| --- | --- |
| `GET /api/recommendations` | `{movies: [TitleSummary], shows: [TitleSummary], basis: "library" \| "trending"}` — up to 12 each, different on every call (`Cache-Control: no-store`) |

*Library* (you track something): up to 10 watched and 5 watch-list titles are picked at random as seeds; TMDB's
recommendations for each (cached 72 h) score **+2 per watched seed, +1 per watch-list seed**; titles you already track and
titles outside your two most common original languages are removed; the best 30 are shuffled and 12 returned.
*Trending* (you track nothing yet): TMDB's trending titles of the week.

## Import / export 🔒

| Route | Request | Reply |
| --- | --- | --- |
| `GET /api/tracking/export` | — | `text/csv` attachment `watchtracker-export-YYYY-MM-DD.csv` with columns `title,type,status,tmdb_id,episodes` |
| `POST /api/tracking/import` | body = the CSV file, `Content-Type: text/csv` (max 2 MB, 2000 rows) | `{imported, duplicates, notFound: [{line, title}], errors: [{line, message}]}` |

* The first line must be a header; columns may be in any order and any letter case: `title`, `type`, `status`, `year`,
  `tmdb_id`, `episodes`. At least `type` and `title` (or `tmdb_id`) are required.
* Values are case-insensitive: type `movie`/`film` or `tv`/`show`/`series`; status `watched` or `watchlist` (empty =
  watch list).
* With `tmdb_id` the title is exact; otherwise TMDB is searched by title (the `year` picks between same-named titles).
* `episodes` (shows) lists ticked episodes compactly, e.g. `S1E1-7 S2E1-3 S2E5`; only aired, existing episodes are
  ticked. A show with status `watched` and no `episodes` gets every aired episode ticked.
* Titles already on the list count as `duplicates`, so importing the same file twice is harmless. The export re-imports
  into any account (it is a full backup of the library, including episode progress).
* CSV rules: quoted fields may contain commas and line breaks; `""` inside quotes is a quote; Excel's byte-order mark is
  accepted. Exported cells starting with `=`, `+`, `-` or `@` get a leading `'` so spreadsheets do not run them as formulas.

## Universes 🔒

A universe is the user's own group of related shows **and** movies. Universes are private: every `:id` route answers
`404` for universes of other users. Names are unique per user (ignoring case), 1–60 characters; at most 100 universes
and 200 titles each. A title can be in several universes.

| Route | Body | Reply |
| --- | --- | --- |
| `GET /api/universes` | — | `[Universe]` sorted by name |
| `POST /api/universes` | `{name}` | `201 Universe` · 409 name used |
| `GET /api/universes/:id` | — | `Universe` |
| `PATCH /api/universes/:id` | `{name}` | `Universe` (rename) · 409 |
| `DELETE /api/universes/:id` | — | `204` (the titles stay on your lists) |
| `POST /api/universes/:id/items` | `{tmdbId, mediaType}` | `201 Universe` · 404 unknown title · 409 already in it |
| `DELETE /api/universes/:id/items/:itemId` | — | `Universe` |
| `GET /api/universes/for-title/:mediaType/:tmdbId` | — | `[Universe]` containing the title, each **without** the title itself (for "More in …") |
| `PUT` / `DELETE /api/universes/:id/cover` | multipart `image` (as for covers) | `Universe` with `coverUrl` (not used by the web app since the redesign) |

`Universe` = `{id, name, coverUrl, items: [{id, tmdbId, mediaType, title, posterPath}]}`. Titles and posters are taken
from TMDB by the server. Changes reach the user's other devices as the real-time message `{scope: "universes"}`.

## Images 🔒

Uploads are `multipart/form-data` with **one** file in the field `image`: JPEG, PNG or WebP, at most **5 MB** and
40 megapixels. The server checks the real file content (not the name), turns the image upright, resizes it, re-encodes
it as WebP and **removes all metadata** (EXIF, GPS position). Files are stored under `DATA_DIR/uploads` with random names
and are served **only to their owner**.

| Route | Reply |
| --- | --- |
| `PUT /api/account/avatar` | `{user}` with `avatarUrl` — 256×256 square |
| `DELETE /api/account/avatar` | `{user}` with `avatarUrl: null` |
| `PUT /api/tracking/:id/cover` | `TrackedItem` with `customCoverUrl` — 500×750 (poster shape) |
| `DELETE /api/tracking/:id/cover` | `TrackedItem` with `customCoverUrl: null` (back to the TMDB poster) |
| `GET /api/media/:key` | the image (`image/webp`, `Cache-Control: private`) · 404 if it is not yours |

The two cover routes stay in the API (and in the tests) for other clients and for covers set before the redesign, but
the web app no longer offers them: the owner only uses the profile picture (decision 66).

Errors: `400` no file / wrong field · `413 TOO_LARGE` over 5 MB · `415 UNSUPPORTED_IMAGE` not a JPEG/PNG/WebP (or too many
pixels) · `429` more than 60 uploads per hour. Replacing or removing an image, or removing the title, deletes the old file.

## Real-time sync 🔒

Socket.IO on the same port, path `/socket.io`. The handshake must carry a valid `wt_session` cookie (otherwise
`connect_error: unauthorized`) and, from a browser, come from the app's own origin. Each connection joins the room of its
user, so messages only ever reach that user's own devices.

| Server → client event | Payload | Meaning |
| --- | --- | --- |
| `change` | `{scope: "tracking", itemId?}` | a title was added, changed (status, episodes) or removed → re-fetch lists/episodes |
| `change` | `{scope: "account"}` | username, e-mail or verification changed → re-fetch `/api/auth/me` |
| `change` | `{scope: "universes"}` | a universe was created, renamed, deleted or its titles changed |
| `session-ended` | — | this login session was ended (logout, password change/reset); the server then disconnects |

Messages contain no data on purpose: clients re-fetch from the API, which stays the single source of truth.

## Example (curl)

```bash
B=http://localhost:3444
curl -c jar -H 'Content-Type: application/json' -d '{"login":"me","password":"my password"}' $B/api/auth/login
curl -b jar $B/api/auth/me
rm jar   # a cookie jar is a login credential: delete it, never commit it
```
