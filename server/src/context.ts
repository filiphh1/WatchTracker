// Composition root: creates every repository and service once and wires them together
// (dependency injection by hand). Tests replace parts (clock, password cost, …) through `overrides`.
import type { Config } from './config.js';
import type { Db } from './db/connection.js';
import { SessionRepository } from './repositories/session-repository.js';
import { UserRepository } from './repositories/user-repository.js';
import { AuthService, type Clock } from './services/auth-service.js';
import { PasswordHasher } from './services/password-hasher.js';

export interface ContextOverrides {
  clock?: Clock;
  passwordHasher?: PasswordHasher;
}

export function buildContext(config: Config, db: Db, overrides: ContextOverrides = {}) {
  const clock = overrides.clock ?? (() => new Date());
  const repos = {
    users: new UserRepository(db),
    sessions: new SessionRepository(db),
  };
  const passwordHasher = overrides.passwordHasher ?? new PasswordHasher(config.env === 'test' ? 4 : 12);
  const auth = new AuthService(repos.users, repos.sessions, passwordHasher, config, clock);
  return { config, db, clock, repos, auth };
}

export type AppContext = ReturnType<typeof buildContext>;
