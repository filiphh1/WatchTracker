// Account routes: register, log in, log out, who am I.
import { loginSchema, registerSchema } from '@watchtracker/shared';
import { Router } from 'express';
import {
  limiter,
  requireAuth,
  SESSION_COOKIE,
  sessionCookieOptions,
  type RateLimits,
} from '../http/middleware.js';
import { parse } from '../http/validate.js';
import type { AuthService } from '../services/auth-service.js';

const MINUTE = 60 * 1000;

export function authRoutes(auth: AuthService, limits: RateLimits): Router {
  const r = Router();

  r.post('/register', limiter(limits.account, 60 * MINUTE), async (req, res) => {
    const user = await auth.register(parse(registerSchema, req.body));
    res.status(201).json({ user });
  });

  r.post('/login', limiter(limits.login, 15 * MINUTE, { onlyFailures: true }), async (req, res) => {
    const { user, token } = await auth.login(parse(loginSchema, req.body), req.get('user-agent'));
    res.cookie(SESSION_COOKIE, token, sessionCookieOptions(req));
    res.json({ user });
  });

  r.post('/logout', (req, res) => {
    if (req.sessionId) auth.logout(req.sessionId);
    const { maxAge: _maxAge, ...opts } = sessionCookieOptions(req);
    res.clearCookie(SESSION_COOKIE, opts);
    res.status(204).end();
  });

  r.get('/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  return r;
}
