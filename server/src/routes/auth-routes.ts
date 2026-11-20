// Account routes: register + verify e-mail, log in/out, who am I, forgotten password.
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '@watchtracker/shared';
import { Router } from 'express';
import type { AppContext } from '../context.js';
import {
  limiter,
  requireAuth,
  SESSION_COOKIE,
  sessionCookieOptions,
  type RateLimits,
} from '../http/middleware.js';
import { parse } from '../http/validate.js';

const MINUTE = 60 * 1000;

export function authRoutes({ auth, accountMail }: AppContext, limits: RateLimits): Router {
  const r = Router();
  // One shared counter for every route that makes the server send an e-mail.
  const mailLimiter = limiter(limits.account, 60 * MINUTE);

  r.post('/register', limiter(limits.account, 60 * MINUTE), async (req, res) => {
    const user = await auth.register(parse(registerSchema, req.body));
    void accountMail.sendVerification(user); // event "user registered" → verification e-mail
    res.status(201).json({ user });
  });

  r.post('/verify-email', limiter(limits.login, 15 * MINUTE, { onlyFailures: true }), (req, res) => {
    const { token } = parse(verifyEmailSchema, req.body);
    res.json({ user: accountMail.verifyEmail(token) });
  });

  r.post('/resend-verification', mailLimiter, (req, res) => {
    accountMail.resendVerification(parse(resendVerificationSchema, req.body).login);
    res.status(202).json({ message: 'If the account exists and is not verified, a new link has been sent.' });
  });

  r.post('/forgot-password', mailLimiter, (req, res) => {
    accountMail.requestPasswordReset(parse(forgotPasswordSchema, req.body).email);
    res.status(202).json({ message: 'If an account uses this address, a reset link has been sent.' });
  });

  r.post('/reset-password', limiter(limits.login, 15 * MINUTE, { onlyFailures: true }), async (req, res) => {
    const { token, password } = parse(resetPasswordSchema, req.body);
    await accountMail.resetPassword(token, password);
    res.status(204).end();
  });

  r.post('/login', limiter(limits.login, 15 * MINUTE, { onlyFailures: true }), async (req, res) => {
    const { user, token } = await auth.login(parse(loginSchema, req.body), req.get('user-agent'));
    res.cookie(SESSION_COOKIE, token, sessionCookieOptions(req));
    res.json({ user });
  });

  r.post('/logout', (req, res) => {
    if (req.sessionId) auth.logout(req.sessionId, req.user!.id);
    const { maxAge: _maxAge, ...opts } = sessionCookieOptions(req);
    res.clearCookie(SESSION_COOKIE, opts);
    res.status(204).end();
  });

  r.get('/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  return r;
}
