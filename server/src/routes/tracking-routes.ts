// List and episode routes. Every route needs a login; every `:id` route goes through
// `ownItem`, which answers 404 unless the tracked item belongs to the logged-in user
// (someone else's item looks exactly like a missing one).
import { addTrackingSchema, listQuerySchema, setStatusSchema, tickSchema } from '@watchtracker/shared';
import express, { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { AppContext } from '../context.js';
import { badRequest, notFound } from '../http/errors.js';
import { requireAuth } from '../http/middleware.js';
import { parse } from '../http/validate.js';

const idSchema = z.coerce.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
const lookupParams = z.object({ mediaType: z.enum(['movie', 'tv']), tmdbId: idSchema });
const seasonNumber = z.coerce.number().int().min(1).max(500);
const seasonParam = z.object({ season: seasonNumber });
const episodeParams = z.object({ season: seasonNumber, episode: z.coerce.number().int().min(1).max(10_000) });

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
  const { tracking, showProgress } = ctx;
  const r = Router();
  r.use(requireAuth);

  r.get('/', async (req, res) => {
    res.json(await tracking.list(req.user!.id, parse(listQuerySchema, req.query)));
  });

  // Next episodes and releases (registered before "/:id" so "upcoming" is not taken for an id).
  r.get('/upcoming', async (req, res) => {
    res.json(await ctx.upcoming.forUser(req.user!.id));
  });

  // CSV export / import (before "/:id" as well).
  r.get('/export', (req, res) => {
    const day = ctx.clock().toISOString().slice(0, 10);
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="watchtracker-export-${day}.csv"`,
      'Cache-Control': 'no-store',
    });
    res.send(ctx.library.exportCsv(req.user!.id));
  });

  r.post(
    '/import',
    express.text({ type: ['text/csv', 'text/plain', 'application/vnd.ms-excel'], limit: '2mb' }),
    async (req, res) => {
      if (typeof req.body !== 'string') throw badRequest('Send the CSV file as text/csv');
      res.json(await ctx.library.importCsv(req.user!.id, req.body));
    },
  );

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

  r.patch('/:id', ownItem(ctx), async (req, res) => {
    const { status } = parse(setStatusSchema, req.body);
    res.json(await tracking.setStatus(req.user!.id, req.trackedItemId!, status));
  });

  r.delete('/:id', ownItem(ctx), async (req, res) => {
    await ctx.mediaService.discard(tracking.remove(req.user!.id, req.trackedItemId!));
    res.status(204).end();
  });

  // ---- Episodes and seasons of a tracked show ----

  r.get('/:id/episodes', ownItem(ctx), async (req, res) => {
    res.json(await showProgress.episodes(req.user!.id, req.trackedItemId!));
  });

  r.put('/:id/seasons/:season/episodes/:episode', ownItem(ctx), async (req, res) => {
    const { season, episode } = parse(episodeParams, req.params);
    const { watched } = parse(tickSchema, req.body);
    res.json(await showProgress.setEpisode(req.user!.id, req.trackedItemId!, season, episode, watched));
  });

  r.put('/:id/seasons/:season', ownItem(ctx), async (req, res) => {
    const { season } = parse(seasonParam, req.params);
    const { watched } = parse(tickSchema, req.body);
    res.json(await showProgress.setSeason(req.user!.id, req.trackedItemId!, season, watched));
  });

  return r;
}
