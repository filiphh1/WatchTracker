// Profile → Account: change username, e-mail and password. Every route requires a login and
// only ever changes the logged-in user's own account (the user id comes from the session, not the request).
import { changeEmailSchema, changePasswordSchema, changeUsernameSchema } from '@watchtracker/shared';
import { Router } from 'express';
import type { AppContext } from '../context.js';
import { requireAuth } from '../http/middleware.js';
import { parse } from '../http/validate.js';

export function accountRoutes({ auth, accountMail }: AppContext): Router {
  const r = Router();
  r.use(requireAuth);

  r.patch('/username', async (req, res) => {
    const body = parse(changeUsernameSchema, req.body);
    res.json({ user: await auth.changeUsername(req.user!.id, body.username, body.currentPassword) });
  });

  // The session stays valid, but the next login needs the new address to be verified.
  r.patch('/email', async (req, res) => {
    const body = parse(changeEmailSchema, req.body);
    const oldEmail = req.user!.email;
    const user = await auth.changeEmail(req.user!.id, body.email, body.currentPassword);
    accountMail.emailChanged(user, oldEmail);
    res.json({ user });
  });

  r.patch('/password', async (req, res) => {
    const body = parse(changePasswordSchema, req.body);
    await auth.changePassword(req.user!.id, body.currentPassword, body.newPassword, req.sessionId!);
    res.status(204).end();
  });

  return r;
}
