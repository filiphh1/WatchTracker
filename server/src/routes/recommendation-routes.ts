// GET /api/recommendations — different on every call (random seeds), so not cached by the browser.
import { Router } from 'express';
import type { AppContext } from '../context.js';
import { requireAuth } from '../http/middleware.js';

export function recommendationRoutes({ recommendations }: AppContext): Router {
  const r = Router();
  r.use(requireAuth);
  r.get('/', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(await recommendations.forUser(req.user!.id));
  });
  return r;
}
