// List routes. Every route needs a login; every `:id` route goes through `ownItem`, which answers 404
// unless the tracked item belongs to the logged-in user (someone else's item looks exactly like a missing one).
import { addTrackingSchema, listQuerySchema, setStatusSchema } from '@watchtracker/shared';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { AppContext } from '../context.js';
import { notFound } from '../http/errors.js';
import { requireAuth } from '../http/middleware.js';
import { parse } from '../http/validate.js';

const idSchema = z.coerce.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
const lookupParams = z.object({ mediaType: z.enum(['movie', 'tv']), tmdbId: idSchema });

/** Ownership middleware: loads req.trackedItemId only for the owner's items. */
export function ownItem(ctx: AppContext): RequestHandler {
  return (req, _res, next) => {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success || !ctx.repos.tracking.findOwned(req.user!.id, id.data)) return next(notFound());
    req.trackedItemId = id.data;
    next();
  };
}

export function trackingRoutes(ctx: AppContext): Router {
  const { tracking } = ctx;
  const r = Router();
  r.use(requireAuth);

  r.get('/', (req, res) => {
    res.json(tracking.list(req.user!.id, parse(listQuerySchema, req.query)));
  });

  r.get('/lookup/:mediaType/:tmdbId', (req, res) => {
    const { mediaType, tmdbId } = parse(lookupParams, req.params);
    res.json({ item: tracking.lookup(req.user!.id, mediaType, tmdbId) });
  });

  r.post('/', async (req, res) => {
    const { tmdbId, mediaType, status } = parse(addTrackingSchema, req.body);
    res
      .status(201)
      .json(await tracking.add(req.user!.id, mediaType, tmdbId, mediaType === 'movie' ? status : undefined));
  });

  r.get('/:id', ownItem(ctx), (req, res) => {
    res.json(tracking.get(req.user!.id, req.trackedItemId!));
  });

  r.patch('/:id', ownItem(ctx), (req, res) => {
    const { status } = parse(setStatusSchema, req.body);
    res.json(tracking.setMovieStatus(req.user!.id, req.trackedItemId!, status));
  });

  r.delete('/:id', ownItem(ctx), (req, res) => {
    tracking.remove(req.user!.id, req.trackedItemId!);
    res.status(204).end();
  });

  return r;
}
