// Tracking: the user's lists.
import { z } from 'zod';
import type { EpisodeRef } from './catalog.js';
import { MEDIA_TYPES, TRACK_STATUSES, type MediaType, type TrackStatus } from './media.js';

export interface TrackedItem {
  /** WatchTracker's own id (use it in /api/tracking/:id), not the TMDB id. */
  id: number;
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  status: TrackStatus;
  addedAt: string;
  watchedAt: string | null;
  genreIds: number[];
  originalLanguage: string | null;
  /** Shows only, filled in list views: aired episodes not yet ticked (null = unknown). */
  remaining?: number | null;
  /** Shows only: next episode with a known date. */
  nextEpisode?: EpisodeRef | null;
}

export const addTrackingSchema = z.object({
  tmdbId: z.number().int().min(1).max(2_000_000_000),
  mediaType: z.enum(MEDIA_TYPES),
  /** Movies only (e.g. "undo remove" of a watched movie); a show's status always comes from its episodes. */
  status: z.enum(TRACK_STATUSES).optional(),
});

export const setStatusSchema = z.object({ status: z.enum(TRACK_STATUSES) });

export const listQuerySchema = z.object({
  mediaType: z.enum(MEDIA_TYPES).optional(),
  status: z.enum(TRACK_STATUSES).optional(),
});
