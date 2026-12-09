// Repository for tracked titles and watched episodes. Every query that reads or changes a user's
// data includes `user_id = ?`, so one user can never touch another user's rows.
import type { MediaType, TrackStatus, TrackedItem } from '@watchtracker/shared';
import type { Db } from '../db/connection.js';
import type { EpisodeKey } from '../domain/show-progress.js';

export interface TrackedRow {
  id: number;
  user_id: number;
  tmdb_id: number;
  media_type: MediaType;
  title: string;
  poster_path: string | null;
  status: TrackStatus;
  added_at: string;
  watched_at: string | null;
  genre_ids: string;
  original_language: string | null;
  custom_cover_key: string | null;
}

export function toTrackedItem(r: TrackedRow): TrackedItem {
  let genreIds: number[] = [];
  try {
    const parsed: unknown = JSON.parse(r.genre_ids);
    if (Array.isArray(parsed)) genreIds = parsed.filter((n): n is number => Number.isInteger(n));
  } catch {
    /* keep [] */
  }
  return {
    id: r.id,
    tmdbId: r.tmdb_id,
    mediaType: r.media_type,
    title: r.title,
    posterPath: r.poster_path,
    status: r.status,
    addedAt: r.added_at,
    watchedAt: r.watched_at,
    genreIds,
    originalLanguage: r.original_language,
    customCoverUrl: r.custom_cover_key ? `/api/media/${r.custom_cover_key}` : null,
  };
}

export class TrackingRepository {
  constructor(private readonly db: Db) {}

  /** Ownership check built in: returns nothing if the item belongs to someone else. */
  findOwned(userId: number, id: number): TrackedRow | undefined {
    return this.db.prepare('SELECT * FROM tracked_items WHERE id = ? AND user_id = ?').get(id, userId) as
      TrackedRow | undefined;
  }

  findByTmdb(userId: number, mediaType: MediaType, tmdbId: number): TrackedRow | undefined {
    return this.db
      .prepare('SELECT * FROM tracked_items WHERE user_id = ? AND media_type = ? AND tmdb_id = ?')
      .get(userId, mediaType, tmdbId) as TrackedRow | undefined;
  }

  /** Watched: most recently finished first. Watch list: most recently added first. */
  list(userId: number, filter: { mediaType?: MediaType; status?: TrackStatus } = {}): TrackedRow[] {
    const where = ['user_id = ?'];
    const args: (string | number)[] = [userId];
    if (filter.mediaType) {
      where.push('media_type = ?');
      args.push(filter.mediaType);
    }
    if (filter.status) {
      where.push('status = ?');
      args.push(filter.status);
    }
    const order =
      filter.status === 'watched' ? 'COALESCE(watched_at, added_at) DESC, id DESC' : 'added_at DESC, id DESC';
    return this.db
      .prepare(`SELECT * FROM tracked_items WHERE ${where.join(' AND ')} ORDER BY ${order}`)
      .all(...args) as TrackedRow[];
  }

  /** Every tracked show of every user (for the daily status job). */
  allShows(): TrackedRow[] {
    return this.db.prepare("SELECT * FROM tracked_items WHERE media_type = 'tv'").all() as TrackedRow[];
  }

  insert(item: {
    userId: number;
    tmdbId: number;
    mediaType: MediaType;
    title: string;
    posterPath: string | null;
    genreIds: number[];
    originalLanguage: string | null;
    status?: TrackStatus;
    now: string;
  }): TrackedRow {
    const status = item.status ?? 'watchlist';
    const { lastInsertRowid } = this.db
      .prepare(
        `INSERT INTO tracked_items (user_id, tmdb_id, media_type, title, poster_path, status, added_at, watched_at,
                                    genre_ids, original_language)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        item.userId,
        item.tmdbId,
        item.mediaType,
        item.title,
        item.posterPath,
        status,
        item.now,
        status === 'watched' ? item.now : null,
        JSON.stringify(item.genreIds),
        item.originalLanguage,
      );
    return this.findOwned(item.userId, Number(lastInsertRowid))!;
  }

  /** Moving to "watched" records when; moving back clears it. Keeps the first finish date if already watched. */
  setStatus(userId: number, id: number, status: TrackStatus, now: string): void {
    this.db
      .prepare(
        `UPDATE tracked_items
            SET watched_at = CASE WHEN ? = 'watched' THEN (CASE WHEN status = 'watched' THEN watched_at ELSE ? END)
                                  ELSE NULL END,
                status = ?
          WHERE id = ? AND user_id = ?`,
      )
      .run(status, now, status, id, userId);
  }

  /** Stores the new cover key and returns the previous one. */
  setCoverKey(userId: number, id: number, key: string | null): string | null {
    const old = this.findOwned(userId, id)?.custom_cover_key ?? null;
    this.db
      .prepare('UPDATE tracked_items SET custom_cover_key = ? WHERE id = ? AND user_id = ?')
      .run(key, id, userId);
    return old;
  }

  delete(userId: number, id: number): boolean {
    return (
      this.db.prepare('DELETE FROM tracked_items WHERE id = ? AND user_id = ?').run(id, userId).changes > 0
    );
  }

  // ---- episodes (the caller has already checked that the item belongs to the user) ----

  watchedEpisodes(itemId: number): EpisodeKey[] {
    return this.db
      .prepare(
        `SELECT season_number AS season, episode_number AS episode FROM watched_episodes
          WHERE tracked_item_id = ? ORDER BY season_number, episode_number`,
      )
      .all(itemId) as EpisodeKey[];
  }

  /** The user's show with the most recently ticked episode (null if nothing is ticked). */
  lastTickedShow(userId: number): number | null {
    const row = this.db
      .prepare(
        `SELECT e.tracked_item_id AS id FROM watched_episodes e
           JOIN tracked_items i ON i.id = e.tracked_item_id
          WHERE i.user_id = ? AND i.status = 'watchlist'
          ORDER BY e.watched_at DESC, e.rowid DESC LIMIT 1`,
      )
      .get(userId) as { id: number } | undefined;
    return row?.id ?? null;
  }

  setEpisodes(itemId: number, episodes: EpisodeKey[], watched: boolean, now: string): void {
    const add = this.db.prepare(
      `INSERT INTO watched_episodes (tracked_item_id, season_number, episode_number, watched_at)
       VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING`,
    );
    const remove = this.db.prepare(
      'DELETE FROM watched_episodes WHERE tracked_item_id = ? AND season_number = ? AND episode_number = ?',
    );
    this.db.transaction(() => {
      for (const e of episodes) {
        if (watched) add.run(itemId, e.season, e.episode, now);
        else remove.run(itemId, e.season, e.episode);
      }
    })();
  }

  clearEpisodes(itemId: number): void {
    this.db.prepare('DELETE FROM watched_episodes WHERE tracked_item_id = ?').run(itemId);
  }
}
