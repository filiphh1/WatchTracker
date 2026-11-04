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

Rules: username 3–30 characters (letters, digits, `.`, `-`, `_`), unique ignoring case; e-mail unique ignoring case;
password 8 characters to 72 bytes.

`user` = `{id, username, email, emailVerified, createdAt}` — never the password hash.

## Account 🔒 (Profile → Account)

| Route | Body | Success | Errors |
| --- | --- | --- | --- |
| `PATCH /api/account/username` | `{username, currentPassword}` | `200 {user}` | 400, 401 `WRONG_PASSWORD`, 409 |
| `PATCH /api/account/email` | `{email, currentPassword}` | `200 {user}` — the new address is unverified | 400, 401, 409 |
| `PATCH /api/account/password` | `{currentPassword, newPassword}` | `204` — **other devices are logged out**, this one stays | 400, 401 |

## Example (curl)

```bash
B=http://localhost:3444
curl -c jar -H 'Content-Type: application/json' -d '{"login":"me","password":"my password"}' $B/api/auth/login
curl -b jar $B/api/auth/me
rm jar   # a cookie jar is a login credential: delete it, never commit it
```
