import type { Migration } from './index.js';

// Cache of TMDB responses (cache-aside). Rows past `expires_at` are refreshed on next use and
// deleted by the daily clean-up after a grace period.
export const m002: Migration = {
  version: 2,
  name: 'tmdb cache',
  up: `
    CREATE TABLE tmdb_cache (
      cache_key  TEXT PRIMARY KEY,
      data       TEXT NOT NULL,
      fetched_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
    CREATE INDEX idx_tmdb_cache_expires ON tmdb_cache(expires_at);
  `,
};
