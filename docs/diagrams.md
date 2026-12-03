# WatchTracker — diagrams

Mermaid diagrams (GitHub renders them; elsewhere paste them into <https://mermaid.live>). They describe the system as
built.

## 1. Use cases

```mermaid
flowchart LR
    Visitor(["Visitor"])
    User(["Registered User"])
    Scheduler[["Scheduler<br/>(system timer)"]]

    subgraph WT["WatchTracker"]
        Register(["Register and verify e-mail"])
        Login(["Log in / log out"])
        Reset(["Reset forgotten password"])
        Search(["Search and view a title"])
        Lists(["Manage lists"])
        Episodes(["Track episodes and seasons"])
        Sync(["Real-time sync across devices"])
        Picture(["Upload profile picture"])
        Notify(["Receive notifications"])
        Recs(["Get recommendations"])
        ImportExport(["Import / export CSV"])
        Universes(["Manage universes"])
    end

    TMDB[["TMDB API"]]
    Mail[["E-mail service · SMTP"]]
    Push[["Push service · Apple / Google"]]

    Visitor --- Register & Login & Reset
    User --- Login & Search & Lists & Episodes & Sync & Picture & Recs & ImportExport & Universes
    Scheduler --- Notify
    Register & Reset --- Mail
    Notify --- Push & Mail
    Search & Lists & Episodes & Notify & Recs & ImportExport --- TMDB
```

## 2. Software architecture (layers, adapters, patterns)

```mermaid
flowchart TB
    subgraph Client["Browser / installed PWA — React 19 + TypeScript (Vite)"]
        UI["Pages and components"] --> Hooks["Hooks + TanStack Query cache"]
        Hooks --> ApiClient["REST client (fetch)"]
        RTC["useRealtime<br/>Socket.IO client"] -->|invalidate queries| Hooks
        SW["Service worker<br/>install + push"]
    end

    subgraph Server["Node.js 24 + Express 5 + TypeScript"]
        MW["Middleware chain<br/>helmet · same-origin · session · requireAuth · ownership · rate limit · zod validation"]
        Routes["Routes"]
        Services["Services<br/>auth · account mail · catalog · tracking · show progress · upcoming ·<br/>notifications · digest · recommendations · library (CSV) · media · universes"]
        Domain["Domain rules (pure functions)<br/>show status · calendar dates · CSV"]
        Repos["Repositories — all SQL, always with user_id"]
        Bus["EventBus (Observer)"]
        RT["Socket.IO gateway<br/>one room per user"]
        Jobs["Scheduler (node-cron, TZ)<br/>hourly notifications · nightly re-check · weekly digest"]
        subgraph Adapters["Adapters (replaceable)"]
            Tmdb["TmdbClient<br/>cache-aside · timeout · retry · concurrency limit"]
            Mailer["Mailer<br/>SMTP (Nodemailer) / memory"]
            PushC["NotificationChannel (Strategy)<br/>Web Push"]
            Store["StorageService<br/>local disk (multer + sharp)"]
        end
    end

    DB[("SQLite (WAL)<br/>versioned migrations")]
    Files[("DATA_DIR/uploads")]
    TMDB[["TMDB API"]]
    SMTP[["SMTP relay"]]
    PushSvc[["Apple / Google push"]]

    ApiClient -->|HTTPS · JSON · cookie| MW --> Routes --> Services
    RTC <-->|WebSocket · same cookie| RT
    Services --> Domain
    Services --> Repos --> DB
    Services -->|publish| Bus -->|subscribe| RT
    Jobs --> Services
    Services --> Tmdb --> TMDB
    Tmdb -. cache .-> DB
    Services --> Mailer --> SMTP
    Services --> PushC --> PushSvc --> SW
    Services --> Store --> Files
```

Design patterns you can point at in the code: **Repository** (`server/src/repositories`), **Service layer**
(`server/src/services`), **Adapter** (`server/src/adapters`: TMDB, mail, push, storage), **Observer / pub-sub**
(`lib/event-bus.ts` → `realtime.ts`), **Strategy** (`NotificationChannel`; `LibraryStrategy` / `TrendingStrategy` for
recommendations), **Middleware chain** (`app.ts`), **Cache-aside** (`TmdbClient.get`), **Dependency injection /
composition root** (`context.ts`), **Singleton by construction** (one database connection, created in `index.ts`),
and on the client **custom hooks + component composition** (`api/*.ts`, `components/*`).

## 3. Deployment — Raspberry Pi with Home Assistant OS

```mermaid
flowchart LR
    Devices["Your devices<br/>phones (Home Screen app), laptops<br/>home network or VPN"]

    subgraph Pi["Raspberry Pi · Home Assistant OS · Docker"]
        App["watchtracker container<br/>ghcr.io/filiphh1/watchtracker<br/>HTTPS :3444 · runs as uid 1000<br/>health check · restart unless-stopped"]
        Data[("/share/watchtracker/data<br/>watchtracker.db · uploads · backups")]
        Certs["/share/watchtracker/certs/app<br/>mounted read-only"]
        Certs -->|:ro| App
        App --> Data
    end

    TMDB[["TMDB API"]]
    SMTP[["SMTP relay<br/>Gmail / Brevo"]]
    PushSvc[["Push service<br/>Apple / Google"]]

    Devices -->|HTTPS 3444| App
    App --> TMDB & SMTP & PushSvc
```

## 4. Data model

```mermaid
erDiagram
    users ||--o{ sessions : "logs in with"
    users ||--o{ email_tokens : "receives"
    users ||--o{ tracked_items : "tracks"
    tracked_items ||--o{ watched_episodes : "has ticks"
    users ||--o{ push_subscriptions : "devices"
    users ||--o{ notified_events : "already told about"
    users ||--o{ universes : "owns"
    universes ||--o{ universe_items : "contains"

    users {
        int id PK
        text username UK "NOCASE"
        text email UK "NOCASE"
        text password_hash "bcrypt"
        text email_verified_at
        text avatar_key
        int notify_episodes
        int notify_releases
        int weekly_digest
    }
    sessions {
        text token_hash PK "HMAC of the cookie token"
        int user_id FK
        text expires_at "sliding, 1 year"
    }
    email_tokens {
        int id PK
        int user_id FK
        text purpose "verify | reset"
        text token_hash UK "SHA-256"
        text expires_at
        text used_at
    }
    tracked_items {
        int id PK
        int user_id FK
        int tmdb_id "UNIQUE with user_id, media_type"
        text media_type "movie | tv"
        text title
        text status "watchlist | watched"
        text added_at
        text watched_at
        text custom_cover_key
    }
    watched_episodes {
        int tracked_item_id PK, FK
        int season_number PK "> 0"
        int episode_number PK
        text watched_at
    }
    push_subscriptions {
        int id PK
        int user_id FK
        text endpoint UK
    }
    notified_events {
        int user_id PK, FK
        text event_key PK "ep:1396:S2E4 · release:movie:… · digest:2026-W45"
    }
    universes {
        int id PK
        int user_id FK
        text name "UNIQUE per user, NOCASE"
        text cover_key
    }
    universe_items {
        int id PK
        int universe_id FK
        int tmdb_id
        text media_type
    }
    tmdb_cache {
        text cache_key PK
        text data "JSON"
        text expires_at
    }
    schema_migrations {
        int version PK
        text applied_at
    }
```

## 5. Sequence — tick an episode on the phone, the laptop updates

```mermaid
sequenceDiagram
    autonumber
    actor Phone
    participant API as Express API
    participant SPS as ShowProgressService
    participant DB as SQLite
    participant Bus as EventBus
    participant RT as Socket.IO
    actor Laptop

    Note over Laptop,RT: Laptop is connected (session cookie checked at handshake), in room user:7
    Phone->>Phone: circle turns green at once (optimistic update)
    Phone->>API: PUT /api/tracking/42/seasons/1/episodes/3 {watched: true}
    API->>API: session → requireAuth → ownItem (id 42 belongs to user 7?)
    API->>SPS: setEpisode(7, 42, 1, 3, true)
    SPS->>SPS: episode exists and has aired (today in TZ)?
    SPS->>DB: INSERT watched_episodes
    SPS->>SPS: computeProgress → status (watched ⇔ all aired ticked)
    SPS->>DB: UPDATE status if it changed
    SPS->>Bus: publish tracking.changed (user 7, item 42)
    Bus->>RT: listener
    RT-->>Laptop: change {scope: "tracking", itemId: 42} (room user:7 only)
    API-->>Phone: 200 EpisodesResponse (replaces the optimistic state)
    Laptop->>API: GET lists / episodes (React Query refetch, ≤ 250 ms bundled)
    API-->>Laptop: fresh data — screen updates without reloading
```

## 6. Sequence — registration and e-mail confirmation

```mermaid
sequenceDiagram
    autonumber
    actor Visitor
    participant API as Express API
    participant Auth as AuthService
    participant AMS as AccountMailService
    participant DB as SQLite
    participant SMTP as SMTP relay
    actor Inbox as Visitor's inbox

    Visitor->>API: POST /api/auth/register {username, email, password}
    API->>API: rate limit · zod validation (shared rules)
    API->>Auth: register()
    Auth->>DB: username / e-mail free? (case-insensitive)
    Auth->>DB: INSERT user (bcrypt hash, unverified)
    API->>AMS: sendVerification(user) — in the background
    AMS->>DB: invalidate older links · INSERT email_token (SHA-256 of random token, 48 h)
    API-->>Visitor: 201 "check your inbox"
    AMS->>SMTP: verification e-mail with APP_URL/verify-email?token=…
    SMTP-->>Inbox: e-mail
    Inbox->>API: POST /api/auth/verify-email {token}
    API->>AMS: verifyEmail(token)
    AMS->>DB: usable token? (hash, purpose, not used, not expired) → mark used
    AMS->>DB: users.email_verified_at = now
    API-->>Visitor: 200 — can log in now
```
