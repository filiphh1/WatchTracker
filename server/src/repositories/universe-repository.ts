// Repository for universes. Every query is limited to the owner's universes (user_id = ?).
import type { MediaType, Universe, UniverseItem } from '@watchtracker/shared';
import type { Db } from '../db/connection.js';

interface UniverseRow {
  id: number;
  user_id: number;
  name: string;
  cover_key: string | null;
}

interface ItemRow {
  id: number;
  universe_id: number;
  tmdb_id: number;
  media_type: MediaType;
  title: string;
  poster_path: string | null;
}

const toItem = (r: ItemRow): UniverseItem => ({
  id: r.id,
  tmdbId: r.tmdb_id,
  mediaType: r.media_type,
  title: r.title,
  posterPath: r.poster_path,
});

export class UniverseRepository {
  constructor(private readonly db: Db) {}

  private toUniverse(u: UniverseRow): Universe {
    const items = this.db
      .prepare('SELECT * FROM universe_items WHERE universe_id = ? ORDER BY added_at, id')
      .all(u.id) as ItemRow[];
    return {
      id: u.id,
      name: u.name,
      coverUrl: u.cover_key ? `/api/media/${u.cover_key}` : null,
      items: items.map(toItem),
    };
  }

  list(userId: number): Universe[] {
    const rows = this.db
      .prepare('SELECT * FROM universes WHERE user_id = ? ORDER BY name COLLATE NOCASE')
      .all(userId) as UniverseRow[];
    return rows.map((u) => this.toUniverse(u));
  }

  findOwned(userId: number, id: number): Universe | undefined {
    const row = this.db.prepare('SELECT * FROM universes WHERE id = ? AND user_id = ?').get(id, userId) as
      UniverseRow | undefined;
    return row ? this.toUniverse(row) : undefined;
  }

  findByName(userId: number, name: string): { id: number } | undefined {
    return this.db.prepare('SELECT id FROM universes WHERE user_id = ? AND name = ?').get(userId, name) as
      { id: number } | undefined;
  }

  count(userId: number): number {
    return (
      this.db.prepare('SELECT COUNT(*) AS n FROM universes WHERE user_id = ?').get(userId) as { n: number }
    ).n;
  }

  create(userId: number, name: string, now: string): number {
    return Number(
      this.db
        .prepare('INSERT INTO universes (user_id, name, created_at) VALUES (?, ?, ?)')
        .run(userId, name, now).lastInsertRowid,
    );
  }

  rename(userId: number, id: number, name: string): void {
    this.db.prepare('UPDATE universes SET name = ? WHERE id = ? AND user_id = ?').run(name, id, userId);
  }

  /** Returns the cover key of the deleted universe (its file is removed by the caller). */
  delete(userId: number, id: number): string | null {
    const key = (
      this.db.prepare('SELECT cover_key FROM universes WHERE id = ? AND user_id = ?').get(id, userId) as
        { cover_key: string | null } | undefined
    )?.cover_key;
    this.db.prepare('DELETE FROM universes WHERE id = ? AND user_id = ?').run(id, userId);
    return key ?? null;
  }

  setCoverKey(userId: number, id: number, key: string | null): string | null {
    const old = (
      this.db.prepare('SELECT cover_key FROM universes WHERE id = ? AND user_id = ?').get(id, userId) as
        { cover_key: string | null } | undefined
    )?.cover_key;
    this.db.prepare('UPDATE universes SET cover_key = ? WHERE id = ? AND user_id = ?').run(key, id, userId);
    return old ?? null;
  }

  hasItem(universeId: number, mediaType: MediaType, tmdbId: number): boolean {
    return !!this.db
      .prepare('SELECT 1 FROM universe_items WHERE universe_id = ? AND media_type = ? AND tmdb_id = ?')
      .get(universeId, mediaType, tmdbId);
  }

  addItem(
    universeId: number,
    item: { tmdbId: number; mediaType: MediaType; title: string; posterPath: string | null },
    now: string,
  ): UniverseItem {
    const { lastInsertRowid } = this.db
      .prepare(
        `INSERT INTO universe_items (universe_id, tmdb_id, media_type, title, poster_path, added_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(universeId, item.tmdbId, item.mediaType, item.title, item.posterPath, now);
    return toItem(
      this.db.prepare('SELECT * FROM universe_items WHERE id = ?').get(lastInsertRowid) as ItemRow,
    );
  }

  /** Removes an item only if it belongs to one of the user's universes. */
  removeItem(userId: number, universeId: number, itemId: number): boolean {
    return (
      this.db
        .prepare(
          `DELETE FROM universe_items WHERE id = ? AND universe_id = ?
             AND universe_id IN (SELECT id FROM universes WHERE user_id = ?)`,
        )
        .run(itemId, universeId, userId).changes > 0
    );
  }

  /** The user's universes that contain this title. */
  containing(userId: number, mediaType: MediaType, tmdbId: number): Universe[] {
    const rows = this.db
      .prepare(
        `SELECT u.* FROM universes u JOIN universe_items i ON i.universe_id = u.id
          WHERE u.user_id = ? AND i.media_type = ? AND i.tmdb_id = ? ORDER BY u.name COLLATE NOCASE`,
      )
      .all(userId, mediaType, tmdbId) as UniverseRow[];
    return rows.map((u) => this.toUniverse(u));
  }
}
