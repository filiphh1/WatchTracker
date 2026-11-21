// Tracking: the user's lists.
import { z } from 'zod';
import type { Episode, EpisodeRef } from './catalog.js';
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
  /** URL of the user's own cover image (served only to its owner), or null = use the TMDB poster. */
  customCoverUrl: string | null;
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

/** Progress of one show, derived from its episode ticks. */
export interface ShowProgress {
  status: TrackStatus;
  /** Episodes with an air date on or before today (specials excluded). */
  airedCount: number;
  /** Aired episodes that are ticked. */
  watchedCount: number;
  /** Aired episodes not ticked yet ("N episodes left"). */
  remaining: number;
  /** First episode with a date after today, if known. */
  nextEpisode: EpisodeRef | null;
}

export interface EpisodeState extends Episode {
  aired: boolean;
  watched: boolean;
}

export interface SeasonState {
  seasonNumber: number;
  name: string;
  airedCount: number;
  watchedCount: number;
  episodes: EpisodeState[];
}

/** Everything the episode list of a show needs, in one reply. */
export interface EpisodesResponse {
  item: TrackedItem;
  progress: ShowProgress;
  seasons: SeasonState[];
}

export const tickSchema = z.object({ watched: z.boolean() });

export const listQuerySchema = z.object({
  mediaType: z.enum(MEDIA_TYPES).optional(),
  status: z.enum(TRACK_STATUSES).optional(),
});
