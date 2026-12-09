// Push subscriptions, notification settings and the "already notified" record.
import type { NotificationSettings, PushSubscriptionInput } from '@watchtracker/shared';
import type { Db } from '../db/connection.js';

export interface SubscriptionRow {
  id: number;
  user_id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export class NotificationRepository {
  constructor(private readonly db: Db) {}

  /** Saves a device. An endpoint is unique: if another account used this browser before, it moves over. */
  saveSubscription(
    userId: number,
    s: PushSubscriptionInput,
    userAgent: string | undefined,
    now: string,
  ): void {
    this.db
      .prepare(
        `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh,
                                             auth = excluded.auth, user_agent = excluded.user_agent`,
      )
      .run(userId, s.endpoint, s.keys.p256dh, s.keys.auth, userAgent?.slice(0, 255) ?? null, now);
  }

  subscriptions(userId: number): SubscriptionRow[] {
    return this.db
      .prepare('SELECT * FROM push_subscriptions WHERE user_id = ?')
      .all(userId) as SubscriptionRow[];
  }

  /** Only removes the caller's own subscription. */
  deleteSubscription(userId: number, endpoint: string): boolean {
    return (
      this.db
        .prepare('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?')
        .run(userId, endpoint).changes > 0
    );
  }

  /** Used when the push service says a subscription no longer exists (404/410). */
  deleteSubscriptionById(id: number): void {
    this.db.prepare('DELETE FROM push_subscriptions WHERE id = ?').run(id);
  }

  usersWithSubscriptions(): number[] {
    return (
      this.db.prepare('SELECT DISTINCT user_id FROM push_subscriptions').all() as { user_id: number }[]
    ).map((r) => r.user_id);
  }

  settings(userId: number): NotificationSettings {
    const r = this.db
      .prepare(
        'SELECT notify_episodes, notify_releases, notify_sequels, weekly_digest FROM users WHERE id = ?',
      )
      .get(userId) as
      | { notify_episodes: number; notify_releases: number; notify_sequels: number; weekly_digest: number }
      | undefined;
    return {
      episodes: !!r?.notify_episodes,
      releases: !!r?.notify_releases,
      sequels: !!r?.notify_sequels,
      weeklyDigest: !!r?.weekly_digest,
    };
  }

  updateSettings(userId: number, s: Partial<NotificationSettings>): void {
    const current = this.settings(userId);
    const next = { ...current, ...s };
    this.db
      .prepare(
        'UPDATE users SET notify_episodes = ?, notify_releases = ?, notify_sequels = ?, weekly_digest = ? WHERE id = ?',
      )
      .run(
        Number(next.episodes),
        Number(next.releases),
        Number(next.sequels),
        Number(next.weeklyDigest),
        userId,
      );
  }

  /** The movies of a franchise already known for this user (empty = never checked before). */
  knownParts(userId: number, collectionId: number): Set<number> {
    const rows = this.db
      .prepare('SELECT tmdb_id FROM collection_parts WHERE user_id = ? AND collection_id = ?')
      .all(userId, collectionId) as { tmdb_id: number }[];
    return new Set(rows.map((r) => r.tmdb_id));
  }

  rememberParts(userId: number, collectionId: number, tmdbIds: number[], now: string): void {
    const insert = this.db.prepare(
      'INSERT INTO collection_parts (user_id, collection_id, tmdb_id, seen_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING',
    );
    this.db.transaction(() => {
      for (const id of tmdbIds) insert.run(userId, collectionId, id, now);
    })();
  }

  /**
   * Claims an event for sending. Returns true only for the first caller ever (atomic INSERT), so the same
   * episode/release is never sent twice — even if two jobs run at the same moment.
   */
  claim(userId: number, eventKey: string, now: string): boolean {
    return (
      this.db
        .prepare(
          'INSERT INTO notified_events (user_id, event_key, notified_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING',
        )
        .run(userId, eventKey, now).changes === 1
    );
  }

  /** Gives a claim back (nothing could be delivered), so a later run tries again. */
  release(userId: number, eventKey: string): void {
    this.db.prepare('DELETE FROM notified_events WHERE user_id = ? AND event_key = ?').run(userId, eventKey);
  }

  deleteOldEvents(before: string): number {
    return this.db.prepare('DELETE FROM notified_events WHERE notified_at < ?').run(before).changes;
  }
}
