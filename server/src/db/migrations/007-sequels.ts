import type { Migration } from './index.js';

// Sequel/prequel notifications: a switch per user, and the movies each franchise (TMDB collection) already had
// when it was last checked for that user, so only movies added later are announced.
export const m007: Migration = {
  version: 7,
  name: 'sequel notifications',
  up: `
    ALTER TABLE users ADD COLUMN notify_sequels INTEGER NOT NULL DEFAULT 1;

    CREATE TABLE collection_parts (
      user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      collection_id INTEGER NOT NULL,
      tmdb_id       INTEGER NOT NULL,
      seen_at       TEXT NOT NULL,
      PRIMARY KEY (user_id, collection_id, tmdb_id)
    );
  `,
};
