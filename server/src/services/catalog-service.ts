// Search and title details. Turns raw TMDB replies into WatchTracker's own types, so the
// rest of the app (and the client) never depends on TMDB's field names.
import type {
  CollectionDetails,
  EpisodeRef,
  MediaType,
  SearchResponse,
  Season,
  TitleDetails,
  TitleSummary,
} from '@watchtracker/shared';
import type { GetOptions, TmdbClient } from '../adapters/tmdb/tmdb-client.js';
import type {
  TmdbEpisodeRef,
  TmdbMovie,
  TmdbSearchItem,
  TmdbTv,
  TmdbVideo,
} from '../adapters/tmdb/tmdb-types.js';

/** TMDB image paths look like "/abc123.jpg"; anything else is dropped so it can never inject a URL. */
export function safeImagePath(p: string | null | undefined): string | null {
  return typeof p === 'string' && /^\/[A-Za-z0-9_.-]{1,100}$/.test(p) ? p : null;
}

const year = (date?: string | null) => (date && /^\d{4}/.test(date) ? Number(date.slice(0, 4)) : null);
const dateOrNull = (d?: string | null) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);

export function toSummary(item: TmdbSearchItem, mediaType: MediaType): TitleSummary {
  return {
    tmdbId: item.id,
    mediaType,
    title: (mediaType === 'movie' ? item.title : item.name) ?? item.title ?? item.name ?? 'Untitled',
    year: year(mediaType === 'movie' ? item.release_date : item.first_air_date),
    posterPath: safeImagePath(item.poster_path),
    overview: item.overview ?? '',
    genreIds: item.genre_ids ?? [],
    originalLanguage: item.original_language ?? null,
    rating: item.vote_average ? Math.round(item.vote_average * 10) / 10 : null,
  };
}

/** Best trailer: official YouTube "Trailer" first, then any YouTube trailer, then a teaser, then any YouTube video. */
export function pickTrailer(videos: TmdbVideo[] = []): string | null {
  const yt = videos.filter((v) => v.site === 'YouTube' && /^[A-Za-z0-9_-]{6,20}$/.test(v.key));
  const rank = (v: TmdbVideo) =>
    (v.type === 'Trailer' ? 0 : v.type === 'Teaser' ? 2 : 4) + (v.official ? 0 : 1);
  return [...yt].sort((a, b) => rank(a) - rank(b))[0]?.key ?? null;
}

function toEpisodeRef(e: TmdbEpisodeRef | null | undefined): EpisodeRef | null {
  if (!e || e.season_number === 0) return null;
  return {
    seasonNumber: e.season_number,
    episodeNumber: e.episode_number,
    name: e.name ?? `Episode ${e.episode_number}`,
    airDate: dateOrNull(e.air_date),
  };
}

export function movieDetails(m: TmdbMovie): TitleDetails {
  return {
    ...toSummary({ ...m, genre_ids: m.genres?.map((g) => g.id) }, 'movie'),
    backdropPath: safeImagePath(m.backdrop_path),
    releaseDate: dateOrNull(m.release_date),
    genres: m.genres?.map((g) => g.name) ?? [],
    runtime: m.runtime ?? null,
    trailerKey: pickTrailer(m.videos?.results),
    status: m.status ?? null,
    collection: m.belongs_to_collection
      ? { id: m.belongs_to_collection.id, name: m.belongs_to_collection.name }
      : null,
    seasons: [],
    nextEpisode: null,
    lastEpisode: null,
  };
}

export function tvDetails(t: TmdbTv): TitleDetails {
  return {
    ...toSummary({ ...t, genre_ids: t.genres?.map((g) => g.id) }, 'tv'),
    backdropPath: safeImagePath(t.backdrop_path),
    releaseDate: dateOrNull(t.first_air_date),
    genres: t.genres?.map((g) => g.name) ?? [],
    runtime: t.episode_run_time?.[0] ?? null,
    trailerKey: pickTrailer(t.videos?.results),
    status: t.status ?? null,
    collection: null,
    // Specials (season 0) never count towards progress, so they are not offered at all.
    seasons: (t.seasons ?? [])
      .filter((s) => s.season_number > 0)
      .map((s) => ({
        seasonNumber: s.season_number,
        name: s.name ?? `Season ${s.season_number}`,
        episodeCount: s.episode_count ?? 0,
        airDate: dateOrNull(s.air_date),
      }))
      .sort((a, b) => a.seasonNumber - b.seasonNumber),
    nextEpisode: toEpisodeRef(t.next_episode_to_air),
    lastEpisode: toEpisodeRef(t.last_episode_to_air),
  };
}

export class CatalogService {
  constructor(private readonly tmdb: TmdbClient) {}

  /** Movies and shows only (people are dropped). */
  async search(query: string, page = 1): Promise<SearchResponse> {
    const res = await this.tmdb.searchMulti(query, page);
    return {
      page: res.page,
      totalPages: Math.min(res.total_pages, 500),
      results: res.results
        .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
        .map((r) => toSummary(r, r.media_type as MediaType)),
    };
  }

  async details(mediaType: MediaType, tmdbId: number, opts?: GetOptions): Promise<TitleDetails> {
    return mediaType === 'movie'
      ? movieDetails(await this.tmdb.movie(tmdbId, opts))
      : tvDetails(await this.tmdb.tv(tmdbId, opts));
  }

  async season(tvId: number, seasonNumber: number, opts?: GetOptions): Promise<Season> {
    const s = await this.tmdb.season(tvId, seasonNumber, opts);
    return {
      seasonNumber: s.season_number,
      name: s.name ?? `Season ${s.season_number}`,
      episodes: s.episodes
        .map((e) => ({
          episodeNumber: e.episode_number,
          name: e.name ?? `Episode ${e.episode_number}`,
          airDate: dateOrNull(e.air_date),
          runtime: e.runtime ?? null,
          overview: e.overview ?? '',
        }))
        .sort((a, b) => a.episodeNumber - b.episodeNumber),
    };
  }

  /** All seasons of a show in one call (1 request for the client instead of one per season). */
  async allSeasons(tvId: number, opts?: GetOptions): Promise<Season[]> {
    const show = await this.details('tv', tvId, opts);
    return Promise.all(show.seasons.map((s) => this.season(tvId, s.seasonNumber, opts)));
  }

  async collection(id: number, opts?: GetOptions): Promise<CollectionDetails> {
    const c = await this.tmdb.collection(id, opts);
    return {
      id: c.id,
      name: c.name,
      parts: c.parts
        .map((p) => ({
          tmdbId: p.id,
          title: p.title ?? 'Untitled',
          posterPath: safeImagePath(p.poster_path),
          releaseDate: dateOrNull(p.release_date),
        }))
        // Oldest first; unreleased parts without a date at the end.
        .sort((a, b) => (a.releaseDate ?? '9999').localeCompare(b.releaseDate ?? '9999')),
    };
  }
}
