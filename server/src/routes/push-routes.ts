// Notification routes: register this device for push, notification settings, test notification.
import { notificationSettingsSchema, pushSubscriptionSchema } from '@watchtracker/shared';
import { Router } from 'express';
import { z } from 'zod';
import { isAllowedPushEndpoint } from '../adapters/push/push-channel.js';
import type { AppContext } from '../context.js';
import { badRequest, HttpError } from '../http/errors.js';
import { requireAuth } from '../http/middleware.js';
import { parse } from '../http/validate.js';

export function pushRoutes(ctx: AppContext): Router {
  const { config, repos, notifications } = ctx;
  const r = Router();
  r.use(requireAuth);

  const requirePush = () => {
    if (!config.vapid)
      throw new HttpError(
        503,
        'Push notifications are not set up on this server (VAPID keys)',
        'PUSH_NOT_CONFIGURED',
      );
    return config.vapid;
  };

  r.get('/vapid-public-key', (_req, res) => {
    res.json({ publicKey: requirePush().publicKey });
  });

  r.post('/subscriptions', (req, res) => {
    requirePush();
    const sub = parse(pushSubscriptionSchema, req.body);
    if (!isAllowedPushEndpoint(sub.endpoint)) throw badRequest('This push service is not supported');
    repos.notifications.saveSubscription(req.user!.id, sub, req.get('user-agent'), ctx.clock().toISOString());
    res.status(201).json({ ok: true });
  });

  r.delete('/subscriptions', (req, res) => {
    const { endpoint } = parse(z.object({ endpoint: z.string().max(1000) }), req.body);
    repos.notifications.deleteSubscription(req.user!.id, endpoint);
    res.status(204).end();
  });

  r.post('/test', async (req, res) => {
    requirePush();
    const delivered = await notifications.test(req.user!.id);
    res.json({ delivered });
  });

  r.get('/settings', (req, res) => {
    res.json({
      ...repos.notifications.settings(req.user!.id),
      devices: repos.notifications.subscriptions(req.user!.id).length,
      pushAvailable: !!config.vapid,
    });
  });

  r.patch('/settings', (req, res) => {
    repos.notifications.updateSettings(req.user!.id, parse(notificationSettingsSchema, req.body));
    res.json(repos.notifications.settings(req.user!.id));
  });

  return r;
}
