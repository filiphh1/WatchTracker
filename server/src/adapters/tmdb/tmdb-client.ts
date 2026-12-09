// Adapter for the TMDB API (v3). Every TMDB request in the app goes through `get()`, which applies:
//   1. cache-aside  — answer from SQLite if fresh, otherwise fetch and store; an expired copy is answered at once
//      and refreshed in the background (stale-while-revalidate) unless the caller asks for fresh data;
//   2. de-duplication — identical requests already in flight share one network call;
//   3. a concurrency limit — at most N requests to TMDB at the same time;
//   4. a timeout per request and one retry on 429 / 5xx.
// The API key is added here and nowhere else; it never reaches the browser, logs or error messages.
import { HttpError } from '../../http/errors.js';
import { ConcurrencyLimiter } from '../../lib/limiter.js';
import { logger } from '../../logger.js';
import type { CacheRepository } from '../../repositories/cache-repository.js';
import type { Clock } from '../../services/auth-service.js';
import type {
  TmdbCollection,
  TmdbMovie,
  TmdbPaged,
  TmdbSearchItem,
  TmdbSeason,
  TmdbTv,
} from './tmdb-types.js';

const HOUR = 60 * 60 * 1000;
export const TTL = {
  search: 6 * HOUR,
  details: 12 * HOUR,
  season: 12 * HOUR,
  collection: 7 * 24 * HOUR,
  recommendations: 72 * HOUR,
};

/** `fresh`: wait for TMDB instead of answering with an expired copy (e.g. the nightly re-check). */
export interface GetOptions {
  fresh?: boolean;
}

export interface TmdbClientOptions {
  apiKey: string | undefined;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  concurrency?: number;
  retryDelayMs?: number;
  baseUrl?: string;
}

export class TmdbClient {
  private readonly limiter: ConcurrencyLimiter;
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;
  private readonly retryDelayMs: number;
  private readonly baseUrl: string;
  /** Number of real network requests made (used by tests and logs). */
  networkCalls = 0;

  constructor(
    private readonly cache: CacheRepository,
    private readonly clock: Clock,
    private readonly opts: TmdbClientOptions,
  ) {
    this.limiter = new ConcurrencyLimiter(opts.concurrency ?? 6);
    this.fetchFn = opts.fetchFn ?? fetch;
    this.timeoutMs = opts.timeoutMs ?? 10_000;
    this.retryDelayMs = opts.retryDelayMs ?? 1_000;
    this.baseUrl = opts.baseUrl ?? 'https://api.themoviedb.org/3';
  }

  get configured(): boolean {
    return !!this.opts.apiKey;
  }

  searchMulti(query: string, page = 1) {
    return this.get<TmdbPaged<TmdbSearchItem>>(
      '/search/multi',
      { query, page, include_adult: 'false' },
      TTL.search,
    );
  }

  movie(id: number, opts?: GetOptions) {
    return this.get<TmdbMovie>(
      `/movie/${id}`,
      { append_to_response: 'videos', include_video_language: 'en,null' },
      TTL.details,
      opts,
    );
  }

  tv(id: number, opts?: GetOptions) {
    return this.get<TmdbTv>(
      `/tv/${id}`,
      { append_to_response: 'videos', include_video_language: 'en,null' },
      TTL.details,
      opts,
    );
  }

  season(tvId: number, seasonNumber: number, opts?: GetOptions) {
    return this.get<TmdbSeason>(`/tv/${tvId}/season/${seasonNumber}`, {}, TTL.season, opts);
  }

  collection(id: number, opts?: GetOptions) {
    return this.get<TmdbCollection>(`/collection/${id}`, {}, TTL.collection, opts);
  }

  /** This week's most popular titles (recommendations for users who track nothing yet). */
  trending(mediaType: 'movie' | 'tv') {
    return this.get<TmdbPaged<TmdbSearchItem>>(`/trending/${mediaType}/week`, {}, TTL.search);
  }

  recommendations(mediaType: 'movie' | 'tv', id: number) {
    return this.get<TmdbPaged<TmdbSearchItem>>(
      `/${mediaType}/${id}/recommendations`,
      {},
      TTL.recommendations,
    );
  }

  /** Cache-aside GET. The cache key never contains the API key. */
  async get<T>(
    path: string,
    params: Record<string, string | number>,
    ttlMs: number,
    opts: GetOptions = {},
  ): Promise<T> {
    if (!this.opts.apiKey)
      throw new HttpError(
        503,
        'The catalogue is not configured on this server (TMDB_API_KEY)',
        'TMDB_NOT_CONFIGURED',
      );

    const query = Object.entries(params)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join('&');
    const key = query ? `${path}?${query}` : path;

    const cached = this.cache.getEntry<T>(key);
    if (cached && cached.expiresAt > this.clock().toISOString()) return cached.value;
    if (cached && !opts.fresh) {
      // Expired: answer at once with the old copy and refresh it in the background. A failed refresh is
      // already logged and leaves the old copy in place.
      this.fetchAndStore<T>(key, ttlMs).catch(() => undefined);
      return cached.value;
    }
    return this.fetchAndStore<T>(key, ttlMs);
  }

  private fetchAndStore<T>(key: string, ttlMs: number): Promise<T> {
    const pending = this.inFlight.get(key);
    if (pending) return pending as Promise<T>;

    const request = this.limiter
      .run(() => this.fetchWithRetry<T>(key))
      .then((data) => {
        const now = this.clock();
        this.cache.set(key, data, now.toISOString(), new Date(now.getTime() + ttlMs).toISOString());
        return data;
      })
      .finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, request);
    return request;
  }

  private async fetchWithRetry<T>(key: string): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      const res = await this.fetchOnce(key);
      if (res.ok) return (await res.json()) as T;
      if (res.status === 404) throw new HttpError(404, 'Title not found', 'NOT_FOUND');
      if (res.status === 401) {
        logger.error('TMDB rejected the API key (401). Check TMDB_API_KEY.');
        throw new HttpError(503, 'The catalogue is not configured correctly', 'TMDB_NOT_CONFIGURED');
      }
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt >= 2) {
        logger.warn(`TMDB ${key.split('?')[0]} failed with ${res.status}`);
        throw new HttpError(
          502,
          'The catalogue service is not answering. Try again later.',
          'TMDB_UNAVAILABLE',
        );
      }
      const retryAfter = Number(res.headers.get('retry-after'));
      const wait =
        Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 5000) : this.retryDelayMs;
      await new Promise((r) => setTimeout(r, wait));
    }
  }

  private async fetchOnce(key: string): Promise<Response> {
    // TMDB accepts two credentials: the 32-character v3 "API Key" (query parameter) or the long
    // v4 "API Read Access Token" (Bearer header). Both work here.
    const apiKey = this.opts.apiKey!;
    const isV3Key = /^[0-9a-f]{32}$/i.test(apiKey);
    const url = isV3Key
      ? `${this.baseUrl}${key}${key.includes('?') ? '&' : '?'}api_key=${encodeURIComponent(apiKey)}`
      : `${this.baseUrl}${key}`;
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (!isV3Key) headers.Authorization = `Bearer ${apiKey}`;
    this.networkCalls++;
    try {
      return await this.fetchFn(url, { signal: AbortSignal.timeout(this.timeoutMs), headers });
    } catch (err) {
      const timedOut = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      // Log without the URL (it contains the key).
      logger.warn(`TMDB ${key.split('?')[0]} ${timedOut ? 'timed out' : 'network error'}`);
      throw new HttpError(
        502,
        'The catalogue service is not answering. Try again later.',
        'TMDB_UNAVAILABLE',
      );
    }
  }
}
