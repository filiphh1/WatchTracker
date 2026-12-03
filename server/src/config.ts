// Reads and validates configuration from environment variables (see .env.example).
// Problems are reported by variable NAME only — values are never printed, because
// some of them are secrets.
import path from 'node:path';
import { z } from 'zod';

const PLACEHOLDER = /^(replace_me.*|your_.*_here)$/;

/**
 * Treats empty strings and the placeholders from .env.example as "not set". Surrounding spaces and
 * quotes (easy to paste by accident) are removed.
 */
const optionalSecret = z
  .string()
  .optional()
  .transform((raw) => {
    const v = raw?.trim().replace(/^(["'])(.*)\1$/, '$2');
    return v === undefined || v === '' || PLACEHOLDER.test(v) ? undefined : v;
  });

const bool = (fallback: boolean) =>
  z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? fallback : v === 'true'));

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3444),
  APP_URL: z.string().url().default('http://localhost:5173'),
  TZ: z.string().min(1).default('UTC'),
  DATA_DIR: z.string().min(1).default('./data'),
  HTTPS: bool(false),
  CERT_DIR: z.string().min(1).default('./certs'),
  SESSION_SECRET: optionalSecret,
  ALLOW_SIGNUP: bool(true),
  TMDB_API_KEY: optionalSecret,
  /** Only for automated browser tests (a local stand-in for TMDB). */
  TMDB_BASE_URL: z.string().url().default('https://api.themoviedb.org/3'),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_SECURE: bool(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().min(3).default('WatchTracker <no-reply@localhost>'),
  VAPID_PUBLIC_KEY: optionalSecret,
  VAPID_PRIVATE_KEY: optionalSecret,
  VAPID_SUBJECT: z.string().default('mailto:admin@localhost'),
});

export interface Config {
  env: 'development' | 'production' | 'test';
  isProduction: boolean;
  port: number;
  appUrl: string;
  timeZone: string;
  dataDir: string;
  dbPath: string;
  uploadsDir: string;
  https: boolean;
  certDir: string;
  sessionSecret: string;
  allowSignup: boolean;
  tmdbApiKey: string | undefined;
  tmdbBaseUrl: string;
  smtp: { host: string; port: number; secure: boolean; user?: string; pass?: string; from: string };
  vapid: { publicKey: string; privateKey: string; subject: string } | undefined;
  clientDist: string;
}

export class ConfigError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Invalid configuration:\n  - ${problems.join('\n  - ')}`);
    this.name = 'ConfigError';
  }
}

function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Builds the Config from an environment object (defaults to process.env).
 * Relative paths are resolved against `cwd` (the project root when started with npm).
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env, cwd: string = process.cwd()): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    // Only the variable name and the rule are reported, never the value.
    throw new ConfigError(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`));
  }
  const e = parsed.data;
  const problems: string[] = [];
  const isProduction = e.NODE_ENV === 'production';

  if (!isValidTimeZone(e.TZ)) problems.push('TZ: not a valid IANA time zone (e.g. Europe/London)');

  let sessionSecret = e.SESSION_SECRET;
  if (!sessionSecret || sessionSecret.length < 32) {
    if (isProduction) {
      problems.push('SESSION_SECRET: required in production, at least 32 characters (openssl rand -hex 32)');
    } else {
      // Development/test convenience only. Sessions do not survive a restart with this.
      sessionSecret = 'dev-only-insecure-session-secret-do-not-use-in-production';
    }
  }

  const vapidSet = [e.VAPID_PUBLIC_KEY, e.VAPID_PRIVATE_KEY].filter(Boolean).length;
  if (vapidSet === 1) problems.push('VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY: set both or neither');

  if (problems.length > 0) throw new ConfigError(problems);

  const dataDir = path.resolve(cwd, e.DATA_DIR);
  return {
    env: e.NODE_ENV,
    isProduction,
    port: e.PORT,
    appUrl: e.APP_URL.replace(/\/+$/, ''),
    timeZone: e.TZ,
    dataDir,
    dbPath: path.join(dataDir, 'watchtracker.db'),
    uploadsDir: path.join(dataDir, 'uploads'),
    https: e.HTTPS,
    certDir: path.resolve(cwd, e.CERT_DIR),
    sessionSecret: sessionSecret!,
    allowSignup: e.ALLOW_SIGNUP,
    tmdbApiKey: e.TMDB_API_KEY,
    tmdbBaseUrl: e.TMDB_BASE_URL.replace(/\/+$/, ''),
    smtp: {
      host: e.SMTP_HOST,
      port: e.SMTP_PORT,
      secure: e.SMTP_SECURE,
      user: e.SMTP_USER || undefined,
      pass: e.SMTP_PASS || undefined,
      from: e.MAIL_FROM,
    },
    vapid:
      e.VAPID_PUBLIC_KEY && e.VAPID_PRIVATE_KEY
        ? { publicKey: e.VAPID_PUBLIC_KEY, privateKey: e.VAPID_PRIVATE_KEY, subject: e.VAPID_SUBJECT }
        : undefined,
    clientDist: path.resolve(cwd, 'client', 'dist'),
  };
}

/** A complete config for automated tests: in-memory paths, no secrets from the real .env. */
export function testConfig(overrides: Partial<Config> = {}): Config {
  return {
    ...loadConfig({ NODE_ENV: 'test', TZ: 'Europe/London', DATA_DIR: './test-data' }),
    ...overrides,
  };
}
