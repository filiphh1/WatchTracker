// Express middleware chain: session lookup → (optional) requireAuth → route handler.
import { parse as parseCookies } from 'cookie';
import type { CookieOptions, NextFunction, Request, RequestHandler, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { SESSION_DAYS, type AuthService } from '../services/auth-service.js';
import { forbidden, unauthorized } from './errors.js';

export const SESSION_COOKIE = 'wt_session';

export function readSessionToken(cookieHeader: string | undefined): string | undefined {
  return cookieHeader ? parseCookies(cookieHeader)[SESSION_COOKIE] : undefined;
}

export function sessionCookieOptions(req: Request): CookieOptions {
  return {
    httpOnly: true, // JavaScript in the page cannot read it
    sameSite: 'lax', // not sent on cross-site POSTs (CSRF protection)
    secure: req.secure, // HTTPS-only whenever the app is reached over HTTPS
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
  };
}

/** Attaches req.user when the request carries a valid session cookie. Never rejects by itself. */
export function loadSession(auth: AuthService): RequestHandler {
  return (req, _res, next) => {
    const found = auth.authenticate(readSessionToken(req.headers.cookie));
    if (found) {
      req.user = found.user;
      req.sessionId = found.sessionId;
    }
    next();
  };
}

/** Rejects the request with 401 unless a user is logged in. Put it on every private route. */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  next(req.user ? undefined : unauthorized());
}

/**
 * Extra CSRF defence on top of SameSite cookies: a state-changing API request that a browser marks
 * as coming from another site is refused. Requests without these headers (curl, tests) are allowed.
 */
export function sameOriginOnly(allowedOrigin: string): RequestHandler {
  return (req, _res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const site = req.get('sec-fetch-site');
    if (site && site !== 'same-origin' && site !== 'none')
      return next(forbidden('Cross-site request refused'));
    const origin = req.get('origin');
    if (origin && origin !== allowedOrigin && origin !== `${req.protocol}://${req.get('host')}`)
      return next(forbidden('Cross-site request refused'));
    next();
  };
}

export interface RateLimits {
  /** Failed logins per IP per 15 minutes. */
  login: number;
  /** Registrations and e-mail requests (verification resend, password reset) per IP per hour. */
  account: number;
  /** Catalogue (TMDB) requests per user per minute. */
  catalog: number;
}

export const DEFAULT_RATE_LIMITS: RateLimits = { login: 10, account: 10, catalog: 120 };

export function limiter(limit: number, windowMs: number, opts: { onlyFailures?: boolean } = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: opts.onlyFailures ?? false,
    message: { error: 'Too many attempts. Please wait a while and try again.', code: 'RATE_LIMITED' },
  });
}
