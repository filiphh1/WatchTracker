// Repository for single-use e-mail tokens. Only a SHA-256 of each token is stored.
import type { Db } from '../db/connection.js';

export type TokenPurpose = 'verify' | 'reset';

export interface EmailTokenRow {
  id: number;
  user_id: number;
  purpose: TokenPurpose;
  token_hash: string;
  created_at: string;
  expires_at: string;
  used_at: string | null;
}

export class EmailTokenRepository {
  constructor(private readonly db: Db) {}

  create(t: {
    userId: number;
    purpose: TokenPurpose;
    tokenHash: string;
    now: string;
    expiresAt: string;
  }): void {
    this.db
      .prepare(
        'INSERT INTO email_tokens (user_id, purpose, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run(t.userId, t.purpose, t.tokenHash, t.now, t.expiresAt);
  }

  /** A token that exists, has this purpose, is not used and not expired. */
  findUsable(tokenHash: string, purpose: TokenPurpose, now: string): EmailTokenRow | undefined {
    return this.db
      .prepare(
        'SELECT * FROM email_tokens WHERE token_hash = ? AND purpose = ? AND used_at IS NULL AND expires_at > ?',
      )
      .get(tokenHash, purpose, now) as EmailTokenRow | undefined;
  }

  markUsed(id: number, now: string): void {
    this.db.prepare('UPDATE email_tokens SET used_at = ? WHERE id = ?').run(now, id);
  }

  /** Invalidates every open token of this purpose for the user (a new request replaces older links). */
  invalidateAll(userId: number, purpose: TokenPurpose, now: string): void {
    this.db
      .prepare('UPDATE email_tokens SET used_at = ? WHERE user_id = ? AND purpose = ? AND used_at IS NULL')
      .run(now, userId, purpose);
  }

  deleteOld(before: string): number {
    return this.db.prepare('DELETE FROM email_tokens WHERE expires_at <= ?').run(before).changes;
  }
}
