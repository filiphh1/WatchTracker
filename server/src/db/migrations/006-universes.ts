import type { Migration } from './index.js';

// Universes — a user's own groups of related shows AND movies (e.g. Breaking Bad, Better Call Saul,
// El Camino). They belong to one user.
export const m006: Migration = {
  version: 6,
  name: 'universes',
  up: `
    CREATE TABLE universes (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name       TEXT NOT NULL COLLATE NOCASE,
      cover_key  TEXT,
      created_at TEXT NOT NULL,
      UNIQUE (user_id, name)
    );

    CREATE TABLE universe_items (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      universe_id INTEGER NOT NULL REFERENCES universes(id) ON DELETE CASCADE,
      tmdb_id     INTEGER NOT NULL,
      media_type  TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
      title       TEXT NOT NULL,
      poster_path TEXT,
      added_at    TEXT NOT NULL,
      UNIQUE (universe_id, tmdb_id, media_type)
    );
    CREATE INDEX idx_universe_items_title ON universe_items(media_type, tmdb_id);
  `,
};
