// Service layer for accounts and login sessions.
// Routes call these methods; the methods enforce the business rules and talk to repositories.
import crypto from 'node:crypto';
import type { LoginInput, PublicUser, RegisterInput } from '@watchtracker/shared';
import type { Config } from '../config.js';
import { EventBus } from '../lib/event-bus.js';
import { conflict, forbidden, HttpError, unauthorized } from '../http/errors.js';
import type { SessionRepository } from '../repositories/session-repository.js';
import { toPublicUser, type UserRepository } from '../repositories/user-repository.js';
import type { PasswordHasher } from './password-hasher.js';

export const SESSION_DAYS = 365;
/** Sessions are extended ("sliding expiry") at most once per hour to avoid a write on every request. */
const TOUCH_INTERVAL_MS = 60 * 60 * 1000;

export type Clock = () => Date;

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: SessionRepository,
    private readonly passwords: PasswordHasher,
    private readonly config: Pick<Config, 'sessionSecret' | 'allowSignup'>,
    private readonly clock: Clock,
    private readonly events: EventBus = new EventBus(),
  ) {}

  /** HMAC of a session token: what the database stores and what identifies a session internally. */
  hashToken(token: string): string {
    return crypto.createHmac('sha256', this.config.sessionSecret).update(token).digest('hex');
  }

  async register(input: RegisterInput): Promise<PublicUser> {
    if (!this.config.allowSignup) throw forbidden('Sign-up is disabled on this server', 'SIGNUP_DISABLED');
    if (this.users.usernameTaken(input.username))
      throw conflict('That username is taken', { username: 'That username is taken' });
    if (this.users.emailTaken(input.email))
      throw conflict('That e-mail is already registered', { email: 'That e-mail is already registered' });
    const passwordHash = await this.passwords.hash(input.password);
    return toPublicUser(this.users.create({ ...input, passwordHash, now: this.clock().toISOString() }));
  }

  /** Checks the credentials and opens a new session. Returns the cookie token (shown only once). */
  async login(input: LoginInput, userAgent?: string): Promise<{ user: PublicUser; token: string }> {
    const row = this.users.findByLogin(input.login);
    const ok = await this.passwords.verify(input.password, row?.password_hash);
    if (!row || !ok) throw unauthorized('Wrong username/e-mail or password');
    // Checked only after the password, so this message does not reveal accounts to strangers.
    if (!row.email_verified_at)
      throw new HttpError(403, 'Please verify your e-mail address first', 'EMAIL_NOT_VERIFIED');

    const token = crypto.randomBytes(32).toString('base64url');
    const now = this.clock();
    this.sessions.create({
      tokenHash: this.hashToken(token),
      userId: row.id,
      now: now.toISOString(),
      expiresAt: this.expiry(now),
      userAgent,
    });
    return { user: toPublicUser(row), token };
  }

  /** Resolves a cookie token to its user, or null if missing/expired/revoked. */
  authenticate(token: string | undefined): { user: PublicUser; sessionId: string } | null {
    if (!token || token.length > 100) return null;
    const sessionId = this.hashToken(token);
    const session = this.sessions.find(sessionId);
    const now = this.clock();
    if (!session) return null;
    if (session.expires_at <= now.toISOString()) {
      this.sessions.delete(sessionId);
      return null;
    }
    const row = this.users.findById(session.user_id);
    if (!row) return null;
    if (now.getTime() - Date.parse(session.last_seen_at) > TOUCH_INTERVAL_MS) {
      this.sessions.touch(sessionId, now.toISOString(), this.expiry(now));
    }
    return { user: toPublicUser(row), sessionId };
  }

  logout(sessionId: string, userId: number): void {
    this.sessions.delete(sessionId);
    this.events.publish({ type: 'sessions.revoked', userId });
  }

  async changeUsername(userId: number, username: string, currentPassword: string): Promise<PublicUser> {
    await this.requirePassword(userId, currentPassword);
    if (this.users.usernameTaken(username, userId))
      throw conflict('That username is taken', { username: 'That username is taken' });
    this.users.updateUsername(userId, username, this.clock().toISOString());
    this.events.publish({ type: 'account.changed', userId });
    return toPublicUser(this.users.findById(userId)!);
  }

  /** The new address starts unverified; the caller sends a verification e-mail. */
  async changeEmail(userId: number, email: string, currentPassword: string): Promise<PublicUser> {
    await this.requirePassword(userId, currentPassword);
    if (this.users.emailTaken(email, userId))
      throw conflict('That e-mail is already registered', { email: 'That e-mail is already registered' });
    this.users.updateEmail(userId, email, this.clock().toISOString());
    this.events.publish({ type: 'account.changed', userId });
    return toPublicUser(this.users.findById(userId)!);
  }

  /** Changes the password and logs out every other device (the current one stays logged in). */
  async changePassword(userId: number, currentPassword: string, newPassword: string, keepSessionId: string) {
    await this.requirePassword(userId, currentPassword);
    await this.setPassword(userId, newPassword, keepSessionId);
  }

  /** Sets a new password and ends every session except `keepSessionId` (password reset keeps none). */
  async setPassword(userId: number, newPassword: string, keepSessionId = ''): Promise<void> {
    const hash = await this.passwords.hash(newPassword);
    this.users.updatePasswordHash(userId, hash, this.clock().toISOString());
    this.sessions.deleteAllForUser(userId, keepSessionId);
    this.events.publish({ type: 'sessions.revoked', userId });
  }

  deleteExpiredSessions(): number {
    return this.sessions.deleteExpired(this.clock().toISOString());
  }

  private async requirePassword(userId: number, password: string): Promise<void> {
    const row = this.users.findById(userId);
    if (!row || !(await this.passwords.verify(password, row.password_hash)))
      throw new HttpError(401, 'Current password is wrong', 'WRONG_PASSWORD', {
        currentPassword: 'Current password is wrong',
      });
  }

  private expiry(now: Date): string {
    return new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  }
}
