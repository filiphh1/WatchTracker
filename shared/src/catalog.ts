// Catalogue data as the WatchTracker API returns it (already cleaned up from TMDB's format).
import { z } from 'zod';
import type { MediaType } from './media.js';

export const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';

/** Builds a poster/backdrop URL. `size` is one of TMDB's sizes, e.g. w185, w342, w780. */
export function tmdbImage(
  path: string | null | undefined,
  size: 'w92' | 'w185' | 'w342' | 'w500' | 'w780' = 'w342',
) {
  return path ? `${TMDB_IMAGE_BASE}/${size}${path}` : null;
}

export interface TitleSummary {
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  year: number | null;
  posterPath: string | null;
  overview: string;
  genreIds: number[];
  originalLanguage: string | null;
  rating: number | null;
}

export interface SearchResponse {
  page: number;
  totalPages: number;
  results: TitleSummary[];
}

export interface EpisodeRef {
  seasonNumber: number;
  episodeNumber: number;
  name: string;
  airDate: string | null;
}

export interface SeasonSummary {
  seasonNumber: number;
  name: string;
  episodeCount: number;
  airDate: string | null;
}

export interface TitleDetails extends TitleSummary {
  backdropPath: string | null;
  releaseDate: string | null;
  genres: string[];
  runtime: number | null;
  /** YouTube video key; open https://www.youtube.com/watch?v={trailerKey} */
  trailerKey: string | null;
  status: string | null;
  /** Movies only: the TMDB franchise ("collection") this movie belongs to. */
  collection: { id: number; name: string } | null;
  /** Shows only (season 0 / specials excluded). */
  seasons: SeasonSummary[];
  nextEpisode: EpisodeRef | null;
  lastEpisode: EpisodeRef | null;
}

export interface Episode {
  episodeNumber: number;
  name: string;
  airDate: string | null;
  runtime: number | null;
  overview: string;
}

export interface Season {
  seasonNumber: number;
  name: string;
  episodes: Episode[];
}

export interface CollectionDetails {
  id: number;
  name: string;
  parts: { tmdbId: number; title: string; posterPath: string | null; releaseDate: string | null }[];
}

/** Query string of GET /api/catalog/search. */
export const searchQuerySchema = z.object({
  q: z.string().trim().min(1, 'Type something to search').max(100),
  page: z.coerce.number().int().min(1).max(500).default(1),
});

/** GET /api/recommendations */
export interface RecommendationsResponse {
  movies: TitleSummary[];
  shows: TitleSummary[];
  /** "library" = based on what you track; "trending" = popular this week (for a new user). */
  basis: 'library' | 'trending';
}
