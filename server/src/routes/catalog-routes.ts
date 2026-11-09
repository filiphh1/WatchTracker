// Catalogue routes: search the catalogue and view a title. Login required (the TMDB quota is the operator's),
// and limited per user so nobody can drain it.
import { searchQuerySchema } from '@watchtracker/shared';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import type { AppContext } from '../context.js';
import { requireAuth, type RateLimits } from '../http/middleware.js';
import { parse } from '../http/validate.js';

const idParam = z.coerce.number().int().min(1).max(2_000_000_000);
const titleParams = z.object({ mediaType: z.enum(['movie', 'tv']), id: idParam });
const seasonParams = z.object({ id: idParam, season: z.coerce.number().int().min(1).max(500) });

export function catalogRoutes({ catalog }: AppContext, limits: RateLimits): Router {
  const r = Router();
  r.use(requireAuth);
  r.use(
    rateLimit({
      windowMs: 60 * 1000,
      limit: limits.catalog,
      keyGenerator: (req) => `user:${req.user!.id}`,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { error: 'Too many requests. Slow down a little.', code: 'RATE_LIMITED' },
    }),
  );

  r.get('/search', async (req, res) => {
    const { q, page } = parse(searchQuerySchema, req.query);
    res.json(await catalog.search(q, page));
  });

  r.get('/title/:mediaType/:id', async (req, res) => {
    const { mediaType, id } = parse(titleParams, req.params);
    res.json(await catalog.details(mediaType, id));
  });

  r.get('/tv/:id/season/:season', async (req, res) => {
    const { id, season } = parse(seasonParams, req.params);
    res.json(await catalog.season(id, season));
  });

  r.get('/tv/:id/seasons', async (req, res) => {
    const { id } = parse(z.object({ id: idParam }), req.params);
    res.json(await catalog.allSeasons(id));
  });

  r.get('/collection/:id', async (req, res) => {
    const { id } = parse(z.object({ id: idParam }), req.params);
    res.json(await catalog.collection(id));
  });

  return r;
}
