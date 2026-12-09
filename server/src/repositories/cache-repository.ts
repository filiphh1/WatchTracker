// Key/value store for cached TMDB responses (JSON text in SQLite).
import type { Db } from '../db/connection.js';

export class CacheRepository {
  constructor(private readonly db: Db) {}

  /** Returns the cached value if present and not expired. */
  get<T>(key: string, now: string): T | undefined {
    const row = this.db
      .prepare('SELECT data FROM tmdb_cache WHERE cache_key = ? AND expires_at > ?')
      .get(key, now) as { data: string } | undefined;
    return row ? (JSON.parse(row.data) as T) : undefined;
  }

  /** Returns the cached value even if it has expired, with its expiry time (for stale-while-revalidate). */
  getEntry<T>(key: string): { value: T; expiresAt: string } | undefined {
    const row = this.db.prepare('SELECT data, expires_at FROM tmdb_cache WHERE cache_key = ?').get(key) as
      { data: string; expires_at: string } | undefined;
    return row ? { value: JSON.parse(row.data) as T, expiresAt: row.expires_at } : undefined;
  }

  set(key: string, value: unknown, now: string, expiresAt: string): void {
    this.db
      .prepare(
        `INSERT INTO tmdb_cache (cache_key, data, fetched_at, expires_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(cache_key) DO UPDATE SET data = excluded.data, fetched_at = excluded.fetched_at,
                                              expires_at = excluded.expires_at`,
      )
      .run(key, JSON.stringify(value), now, expiresAt);
  }

  deleteExpiredBefore(before: string): number {
    return this.db.prepare('DELETE FROM tmdb_cache WHERE expires_at <= ?').run(before).changes;
  }

  clear(): void {
    this.db.prepare('DELETE FROM tmdb_cache').run();
  }
}
