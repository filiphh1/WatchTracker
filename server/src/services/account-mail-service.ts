// E-mail verification and password reset: creates single-use tokens and e-mails links to the user.
// E-mails are sent in the background: a slow or broken mail server never blocks or fails the request.
import crypto from 'node:crypto';
import type { PublicUser } from '@watchtracker/shared';
import type { Mailer, MailMessage } from '../adapters/mail/mailer.js';
import { emailChangedNotice, passwordResetEmail, verificationEmail } from '../adapters/mail/templates.js';
import { HttpError } from '../http/errors.js';
import { EventBus } from '../lib/event-bus.js';
import { logger } from '../logger.js';
import type { EmailTokenRepository, TokenPurpose } from '../repositories/email-token-repository.js';
import { toPublicUser, type UserRepository } from '../repositories/user-repository.js';
import type { AuthService, Clock } from './auth-service.js';

const HOUR = 60 * 60 * 1000;
export const TOKEN_LIFETIME: Record<TokenPurpose, number> = { verify: 48 * HOUR, reset: 1 * HOUR };

const invalidToken = () =>
  new HttpError(400, 'This link is invalid or has expired. Please request a new one.', 'INVALID_TOKEN');

export class AccountMailService {
  constructor(
    private readonly users: UserRepository,
    private readonly tokens: EmailTokenRepository,
    private readonly auth: AuthService,
    private readonly mailer: Mailer,
    private readonly appUrl: string,
    private readonly clock: Clock,
    private readonly events: EventBus = new EventBus(),
  ) {}

  static hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  /** Sends a fresh verification link (older links stop working). */
  sendVerification(user: Pick<PublicUser, 'id' | 'username' | 'email'>): Promise<void> {
    const token = this.issue(user.id, 'verify');
    return this.deliver(
      verificationEmail(user.email, user.username, `${this.appUrl}/verify-email?token=${token}`),
    );
  }

  verifyEmail(token: string): PublicUser {
    const row = this.consume(token, 'verify');
    this.users.markEmailVerified(row.user_id, this.now());
    this.events.publish({ type: 'account.changed', userId: row.user_id });
    return toPublicUser(this.users.findById(row.user_id)!);
  }

  /** Always succeeds from the caller's point of view, so it cannot be used to discover accounts. */
  resendVerification(login: string): void {
    const user = this.users.findByLogin(login);
    if (user && !user.email_verified_at) void this.sendVerification(toPublicUser(user));
  }

  /** Always succeeds from the caller's point of view, so it cannot be used to discover accounts. */
  requestPasswordReset(email: string): void {
    const user = this.users.findByLogin(email);
    if (!user || user.email.toLowerCase() !== email.toLowerCase()) return;
    const token = this.issue(user.id, 'reset');
    void this.deliver(
      passwordResetEmail(user.email, user.username, `${this.appUrl}/reset-password?token=${token}`),
    );
  }

  /** Sets the new password, logs out every device, and (since the inbox was proven) verifies the e-mail. */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    const row = this.consume(token, 'reset');
    await this.auth.setPassword(row.user_id, newPassword);
    this.users.markEmailVerified(row.user_id, this.now());
  }

  /** After an e-mail change: verification link to the new address, a warning to the old one. */
  emailChanged(user: PublicUser, oldEmail: string): void {
    void this.sendVerification(user);
    if (oldEmail.toLowerCase() !== user.email.toLowerCase())
      void this.deliver(emailChangedNotice(oldEmail, user.username, user.email));
  }

  deleteOldTokens(): number {
    return this.tokens.deleteOld(new Date(this.clock().getTime() - 7 * 24 * HOUR).toISOString());
  }

  private issue(userId: number, purpose: TokenPurpose): string {
    const now = this.clock();
    this.tokens.invalidateAll(userId, purpose, now.toISOString());
    const token = crypto.randomBytes(32).toString('base64url');
    this.tokens.create({
      userId,
      purpose,
      tokenHash: AccountMailService.hashToken(token),
      now: now.toISOString(),
      expiresAt: new Date(now.getTime() + TOKEN_LIFETIME[purpose]).toISOString(),
    });
    return token;
  }

  private consume(token: string, purpose: TokenPurpose) {
    if (!token || token.length > 100) throw invalidToken();
    const row = this.tokens.findUsable(AccountMailService.hashToken(token), purpose, this.now());
    if (!row) throw invalidToken();
    this.tokens.markUsed(row.id, this.now());
    return row;
  }

  private deliver(message: MailMessage): Promise<void> {
    return this.mailer.send(message).then(
      () => logger.info(`E-mail sent: "${message.subject}"`),
      (err: unknown) => logger.error(`E-mail could not be sent: "${message.subject}"`, err),
    );
  }

  private now(): string {
    return this.clock().toISOString();
  }
}
