// Universe routes. Every `:id` route goes through `ownUniverse`: someone else's universe answers 404.
import { universeItemSchema, universeNameSchema } from '@watchtracker/shared';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { AppContext } from '../context.js';
import { notFound } from '../http/errors.js';
import { requireAuth } from '../http/middleware.js';
import { parse } from '../http/validate.js';
import { singleImage } from './media-routes.js';

const idSchema = z.coerce.number().int().min(1).max(Number.MAX_SAFE_INTEGER);

export function universeRoutes(ctx: AppContext): Router {
  const { universes, mediaService } = ctx;
  const r = Router();
  r.use(requireAuth);

  const ownUniverse: RequestHandler = (req, _res, next) => {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success || !ctx.repos.universes.findOwned(req.user!.id, id.data)) return next(notFound());
    req.universeId = id.data;
    next();
  };

  r.get('/', (req, res) => {
    res.json(universes.list(req.user!.id));
  });

  r.post('/', (req, res) => {
    res.status(201).json(universes.create(req.user!.id, parse(universeNameSchema, req.body).name));
  });

  // Before "/:id" so "for-title" is not taken for an id.
  r.get('/for-title/:mediaType/:tmdbId', (req, res) => {
    const { mediaType, tmdbId } = parse(
      z.object({ mediaType: z.enum(['movie', 'tv']), tmdbId: idSchema }),
      req.params,
    );
    res.json(universes.forTitle(req.user!.id, mediaType, tmdbId));
  });

  r.get('/:id', ownUniverse, (req, res) => {
    res.json(universes.get(req.user!.id, req.universeId!));
  });

  r.patch('/:id', ownUniverse, (req, res) => {
    res.json(universes.rename(req.user!.id, req.universeId!, parse(universeNameSchema, req.body).name));
  });

  r.delete('/:id', ownUniverse, async (req, res) => {
    await mediaService.discard(universes.remove(req.user!.id, req.universeId!));
    res.status(204).end();
  });

  r.post('/:id/items', ownUniverse, async (req, res) => {
    const { tmdbId, mediaType } = parse(universeItemSchema, req.body);
    res.status(201).json(await universes.addItem(req.user!.id, req.universeId!, mediaType, tmdbId));
  });

  r.delete('/:id/items/:itemId', ownUniverse, (req, res) => {
    const { itemId } = parse(z.object({ itemId: idSchema }), req.params);
    res.json(universes.removeItem(req.user!.id, req.universeId!, itemId));
  });

  r.put('/:id/cover', ownUniverse, singleImage(), async (req, res) => {
    await mediaService.setUniverseCover(req.user!.id, req.universeId!, req.file!.buffer);
    res.json(universes.get(req.user!.id, req.universeId!));
  });

  r.delete('/:id/cover', ownUniverse, async (req, res) => {
    await mediaService.removeUniverseCover(req.user!.id, req.universeId!);
    res.json(universes.get(req.user!.id, req.universeId!));
  });

  return r;
}
