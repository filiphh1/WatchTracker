import type { Migration } from './index.js';

// Dates are stored as ISO-8601 UTC text (e.g. 2026-10-30T19:00:00.000Z).
export const m001: Migration = {
  version: 1,
  name: 'users, sessions, email tokens',
  up: `
    CREATE TABLE users (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      username          TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email             TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash     TEXT NOT NULL,
      email_verified_at TEXT,
      created_at        TEXT NOT NULL,
      updated_at        TEXT NOT NULL
    );

    -- Server-side login sessions. The cookie holds a random token; only its HMAC is stored,
    -- so a copy of the database cannot be used to log in.
    CREATE TABLE sessions (
      token_hash   TEXT PRIMARY KEY,
      user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at   TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      expires_at   TEXT NOT NULL,
      user_agent   TEXT
    );
    CREATE INDEX idx_sessions_user ON sessions(user_id);
    CREATE INDEX idx_sessions_expires ON sessions(expires_at);

    -- Single-use tokens sent by e-mail: 'verify' (confirm address) and 'reset' (new password).
    CREATE TABLE email_tokens (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      purpose     TEXT NOT NULL CHECK (purpose IN ('verify', 'reset')),
      token_hash  TEXT NOT NULL UNIQUE,
      created_at  TEXT NOT NULL,
      expires_at  TEXT NOT NULL,
      used_at     TEXT
    );
    CREATE INDEX idx_email_tokens_user ON email_tokens(user_id, purpose);
  `,
};
