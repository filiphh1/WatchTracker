// Composition root: creates every repository and service once and wires them together
// (dependency injection by hand). Tests replace parts (clock, mailer, …) through `overrides`.
import { SmtpMailer, type Mailer } from './adapters/mail/mailer.js';
import type { Config } from './config.js';
import type { Db } from './db/connection.js';
import { EmailTokenRepository } from './repositories/email-token-repository.js';
import { SessionRepository } from './repositories/session-repository.js';
import { UserRepository } from './repositories/user-repository.js';
import { AccountMailService } from './services/account-mail-service.js';
import { AuthService, type Clock } from './services/auth-service.js';
import { PasswordHasher } from './services/password-hasher.js';

export interface ContextOverrides {
  clock?: Clock;
  passwordHasher?: PasswordHasher;
  mailer?: Mailer;
}

export function buildContext(config: Config, db: Db, overrides: ContextOverrides = {}) {
  const clock = overrides.clock ?? (() => new Date());
  const repos = {
    users: new UserRepository(db),
    sessions: new SessionRepository(db),
    emailTokens: new EmailTokenRepository(db),
  };
  const passwordHasher = overrides.passwordHasher ?? new PasswordHasher(config.env === 'test' ? 4 : 12);
  const mailer = overrides.mailer ?? new SmtpMailer(config.smtp);

  const auth = new AuthService(repos.users, repos.sessions, passwordHasher, config, clock);
  const accountMail = new AccountMailService(
    repos.users,
    repos.emailTokens,
    auth,
    mailer,
    config.appUrl,
    clock,
  );
  return { config, db, clock, repos, mailer, auth, accountMail };
}

export type AppContext = ReturnType<typeof buildContext>;
