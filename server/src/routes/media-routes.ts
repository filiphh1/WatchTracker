// Image routes: upload/remove the profile picture and a title's custom cover; serve images to their owner.
import { Router, type RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import { z } from 'zod';
import type { AppContext } from '../context.js';
import { badRequest, HttpError } from '../http/errors.js';
import { requireAuth } from '../http/middleware.js';
import { parse } from '../http/validate.js';
import { MAX_UPLOAD_BYTES } from '../services/image-service.js';
import { ownItem } from './tracking-routes.js';

/** Accepts exactly one file in the form field "image", kept in memory (max 5 MB), never written as-is to disk. */
export function singleImage(): RequestHandler {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 0, parts: 1 },
  }).single('image');
  return (req, res, next) =>
    upload(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        return next(
          err.code === 'LIMIT_FILE_SIZE'
            ? new HttpError(413, 'The image is larger than 5 MB', 'TOO_LARGE')
            : badRequest('Send one image in the form field "image"'),
        );
      }
      if (err) return next(badRequest('Could not read the upload'));
      if (!req.file) return next(badRequest('Send one image in the form field "image"'));
      next();
    });
}

export function mediaRoutes(ctx: AppContext): { account: Router; tracking: Router; media: Router } {
  const { mediaService } = ctx;
  const uploadLimit = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 60,
    keyGenerator: (req) => `user:${req.user!.id}`,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many uploads. Try again later.', code: 'RATE_LIMITED' },
  });

  // /api/account/avatar
  const account = Router();
  account.use(requireAuth);
  account.put('/avatar', uploadLimit, singleImage(), async (req, res) => {
    res.json({ user: await mediaService.setAvatar(req.user!.id, req.file!.buffer) });
  });
  account.delete('/avatar', async (req, res) => {
    res.json({ user: await mediaService.removeAvatar(req.user!.id) });
  });

  // /api/tracking/:id/cover
  const tracking = Router();
  tracking.use(requireAuth);
  tracking.put('/:id/cover', ownItem(ctx), uploadLimit, singleImage(), async (req, res) => {
    res.json(await mediaService.setCover(req.user!.id, req.trackedItemId!, req.file!.buffer));
  });
  tracking.delete('/:id/cover', ownItem(ctx), async (req, res) => {
    res.json(await mediaService.removeCover(req.user!.id, req.trackedItemId!));
  });

  // /api/media/:key — owner only
  const media = Router();
  media.use(requireAuth);
  media.get('/:key', async (req, res) => {
    const { key } = parse(z.object({ key: z.string().max(64) }), req.params);
    const file = await mediaService.read(req.user!.id, key);
    res.set({
      'Content-Type': file.contentType,
      // Keys are unique per upload, so a cached copy never goes stale; "private" keeps it out of shared caches.
      'Cache-Control': 'private, max-age=31536000, immutable',
      'Content-Disposition': 'inline',
    });
    res.send(file.data);
  });

  return { account, tracking, media };
}
