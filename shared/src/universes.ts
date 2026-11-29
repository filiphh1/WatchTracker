// Universes.
import { z } from 'zod';
import { MEDIA_TYPES, type MediaType } from './media.js';

export interface UniverseItem {
  /** WatchTracker's id of this membership (use it to remove the title from the universe). */
  id: number;
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
}

export interface Universe {
  id: number;
  name: string;
  coverUrl: string | null;
  items: UniverseItem[];
}

export const MAX_UNIVERSES = 100;
export const MAX_UNIVERSE_ITEMS = 200;

export const universeNameSchema = z.object({
  name: z.string().trim().min(1, 'Give the universe a name').max(60, 'At most 60 characters'),
});

export const universeItemSchema = z.object({
  tmdbId: z.number().int().min(1).max(2_000_000_000),
  mediaType: z.enum(MEDIA_TYPES),
});
