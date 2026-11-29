// Ownership lookup for stored images: does this key belong to this user?
import type { Db } from '../db/connection.js';

export class MediaRepository {
  constructor(private readonly db: Db) {}

  ownsKey(userId: number, key: string): boolean {
    return !!this.db
      .prepare(
        `SELECT 1 FROM users WHERE id = ? AND avatar_key = ?
         UNION ALL
         SELECT 1 FROM tracked_items WHERE user_id = ? AND custom_cover_key = ?
         UNION ALL
         SELECT 1 FROM universes WHERE user_id = ? AND cover_key = ?
         LIMIT 1`,
      )
      .get(userId, key, userId, key, userId, key);
  }
}
