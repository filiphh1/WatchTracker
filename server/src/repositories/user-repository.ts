// Repository: the only place that runs SQL on the `users` table. Parameterised queries only.
import type { PublicUser } from '@watchtracker/shared';
import type { Db } from '../db/connection.js';

export interface UserRow {
  id: number;
  username: string;
  email: string;
  password_hash: string;
  email_verified_at: string | null;
  avatar_key: string | null;
  created_at: string;
  updated_at: string;
}

/** The logged-in user as kept on the request (no password hash). */
export type AuthUser = PublicUser;

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    emailVerified: row.email_verified_at !== null,
    createdAt: row.created_at,
    avatarUrl: row.avatar_key ? `/api/media/${row.avatar_key}` : null,
  };
}

export class UserRepository {
  constructor(private readonly db: Db) {}

  findById(id: number): UserRow | undefined {
    return this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
  }

  /** Looks a user up by username or e-mail (both case-insensitive). */
  findByLogin(login: string): UserRow | undefined {
    return this.db.prepare('SELECT * FROM users WHERE username = ? OR email = ?').get(login, login) as
      UserRow | undefined;
  }

  usernameTaken(username: string, exceptId = 0): boolean {
    return !!this.db.prepare('SELECT 1 FROM users WHERE username = ? AND id != ?').get(username, exceptId);
  }

  emailTaken(email: string, exceptId = 0): boolean {
    return !!this.db.prepare('SELECT 1 FROM users WHERE email = ? AND id != ?').get(email, exceptId);
  }

  create(u: { username: string; email: string; passwordHash: string; now: string }): UserRow {
    const { lastInsertRowid } = this.db
      .prepare(
        'INSERT INTO users (username, email, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run(u.username, u.email, u.passwordHash, u.now, u.now);
    return this.findById(Number(lastInsertRowid))!;
  }

  updateUsername(id: number, username: string, now: string): void {
    this.db.prepare('UPDATE users SET username = ?, updated_at = ? WHERE id = ?').run(username, now, id);
  }

  /** A new address must be verified again. */
  updateEmail(id: number, email: string, now: string): void {
    this.db
      .prepare('UPDATE users SET email = ?, email_verified_at = NULL, updated_at = ? WHERE id = ?')
      .run(email, now, id);
  }

  updatePasswordHash(id: number, hash: string, now: string): void {
    this.db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(hash, now, id);
  }

  /** Stores the new avatar key and returns the previous one (so its file can be deleted). */
  setAvatarKey(id: number, key: string | null, now: string): string | null {
    const old = this.findById(id)?.avatar_key ?? null;
    this.db.prepare('UPDATE users SET avatar_key = ?, updated_at = ? WHERE id = ?').run(key, now, id);
    return old;
  }

  /** Users who opted in to the weekly e-mail and have a confirmed address. */
  withWeeklyDigest(): Pick<UserRow, 'id' | 'username' | 'email'>[] {
    return this.db
      .prepare(
        'SELECT id, username, email FROM users WHERE weekly_digest = 1 AND email_verified_at IS NOT NULL',
      )
      .all() as Pick<UserRow, 'id' | 'username' | 'email'>[];
  }

  markEmailVerified(id: number, now: string): void {
    this.db
      .prepare(
        'UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?',
      )
      .run(now, now, id);
  }
}
