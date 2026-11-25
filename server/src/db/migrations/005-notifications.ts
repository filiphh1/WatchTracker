import type { Migration } from './index.js';

// Push subscriptions (one per device/browser), notification settings, and the record of what was
// already sent — the "notified_events" table is what makes notifications idempotent.
export const m005: Migration = {
  version: 5,
  name: 'push subscriptions, notification settings, notified events',
  up: `
    CREATE TABLE push_subscriptions (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      endpoint   TEXT NOT NULL UNIQUE,
      p256dh     TEXT NOT NULL,
      auth       TEXT NOT NULL,
      user_agent TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX idx_push_user ON push_subscriptions(user_id);

    ALTER TABLE users ADD COLUMN notify_episodes INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE users ADD COLUMN notify_releases INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE users ADD COLUMN weekly_digest   INTEGER NOT NULL DEFAULT 0;

    -- event_key examples: 'ep:1396:S2E4', 'release:movie:27205', 'digest:2026-W45'
    CREATE TABLE notified_events (
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      event_key   TEXT NOT NULL,
      notified_at TEXT NOT NULL,
      PRIMARY KEY (user_id, event_key)
    );
  `,
};
