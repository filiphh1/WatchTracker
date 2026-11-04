// Profile → Account: change username, e-mail and password. Every route requires a login and
// only ever changes the logged-in user's own account (the user id comes from the session, not the request).
import { changeEmailSchema, changePasswordSchema, changeUsernameSchema } from '@watchtracker/shared';
import { Router } from 'express';
import { requireAuth } from '../http/middleware.js';
import { parse } from '../http/validate.js';
import type { AuthService } from '../services/auth-service.js';

export function accountRoutes(auth: AuthService): Router {
  const r = Router();
  r.use(requireAuth);

  r.patch('/username', async (req, res) => {
    const body = parse(changeUsernameSchema, req.body);
    res.json({ user: await auth.changeUsername(req.user!.id, body.username, body.currentPassword) });
  });

  r.patch('/email', async (req, res) => {
    const body = parse(changeEmailSchema, req.body);
    res.json({ user: await auth.changeEmail(req.user!.id, body.email, body.currentPassword) });
  });

  r.patch('/password', async (req, res) => {
    const body = parse(changePasswordSchema, req.body);
    await auth.changePassword(req.user!.id, body.currentPassword, body.newPassword, req.sessionId!);
    res.status(204).end();
  });

  return r;
}
