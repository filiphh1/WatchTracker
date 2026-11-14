import type { Migration } from './index.js';

// What each user tracks, and which episodes of a show they have seen.
// A tracked title is identified by (user_id, tmdb_id, media_type): TMDB movie and TV ids overlap.
export const m003: Migration = {
  version: 3,
  name: 'tracked items and watched episodes',
  up: `
    CREATE TABLE tracked_items (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id           INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      tmdb_id           INTEGER NOT NULL,
      media_type        TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
      title             TEXT NOT NULL,
      poster_path       TEXT,
      status            TEXT NOT NULL DEFAULT 'watchlist' CHECK (status IN ('watchlist', 'watched')),
      added_at          TEXT NOT NULL,
      watched_at        TEXT,           -- when it was finished (Watched list is ordered by this)
      genre_ids         TEXT NOT NULL DEFAULT '[]',  -- JSON array, used by recommendations
      original_language TEXT,
      UNIQUE (user_id, tmdb_id, media_type)
    );
    CREATE INDEX idx_tracked_user_status ON tracked_items(user_id, media_type, status);

    CREATE TABLE watched_episodes (
      tracked_item_id INTEGER NOT NULL REFERENCES tracked_items(id) ON DELETE CASCADE,
      season_number   INTEGER NOT NULL CHECK (season_number > 0),   -- specials (season 0) never count
      episode_number  INTEGER NOT NULL CHECK (episode_number > 0),
      watched_at      TEXT NOT NULL,
      PRIMARY KEY (tracked_item_id, season_number, episode_number)
    );
  `,
};
