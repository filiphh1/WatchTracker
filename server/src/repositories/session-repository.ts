// Repository for login sessions. Rows are keyed by the HMAC of the cookie token, never the token itself.
import type { Db } from '../db/connection.js';

export interface SessionRow {
  token_hash: string;
  user_id: number;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  user_agent: string | null;
}

export class SessionRepository {
  constructor(private readonly db: Db) {}

  create(s: { tokenHash: string; userId: number; now: string; expiresAt: string; userAgent?: string }): void {
    this.db
      .prepare(
        'INSERT INTO sessions (token_hash, user_id, created_at, last_seen_at, expires_at, user_agent) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(s.tokenHash, s.userId, s.now, s.now, s.expiresAt, s.userAgent?.slice(0, 255) ?? null);
  }

  find(tokenHash: string): SessionRow | undefined {
    return this.db.prepare('SELECT * FROM sessions WHERE token_hash = ?').get(tokenHash) as
      SessionRow | undefined;
  }

  touch(tokenHash: string, now: string, expiresAt: string): void {
    this.db
      .prepare('UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE token_hash = ?')
      .run(now, expiresAt, tokenHash);
  }

  delete(tokenHash: string): void {
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
  }

  /** Logs a user out everywhere, optionally keeping the current session. */
  deleteAllForUser(userId: number, exceptTokenHash = ''): number {
    return this.db
      .prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?')
      .run(userId, exceptTokenHash).changes;
  }

  deleteExpired(now: string): number {
    return this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now).changes;
  }
}
