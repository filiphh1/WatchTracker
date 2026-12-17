// Personalised recommendations. Strategy pattern: the service picks a strategy for the user —
// "based on your library" when there is one, "trending this week" for a brand-new user.
import type { MediaType, RecommendationsResponse, TitleSummary } from '@watchtracker/shared';
import type { TmdbClient } from '../adapters/tmdb/tmdb-client.js';
import type { TrackedRow, TrackingRepository } from '../repositories/tracking-repository.js';
import { toSummary } from './catalog-service.js';

/** Random numbers in [0, 1); injectable so tests are repeatable. */
export type Rng = () => number;

export interface RecommendationStrategy {
  recommend(library: TrackedRow[], mediaType: MediaType, rng: Rng): Promise<TitleSummary[]>;
}

/** Two full rows of 7 on a wide screen; narrower screens hide the last ones (see .rec-block in styles.css). */
export const PER_LIST = 14;
const POOL = 30;

function shuffle<T>(items: T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** The (up to) two original languages the user watches most — keeps unwanted languages out. */
export function topLanguages(library: TrackedRow[]): Set<string> {
  const counts = new Map<string, number>();
  for (const r of library)
    if (r.original_language) counts.set(r.original_language, (counts.get(r.original_language) ?? 0) + 1);
  return new Set(
    [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([lang]) => lang),
  );
}

/**
 * Based on the library: random seeds (up to 10 watched + 5 on the watch list), TMDB's recommendations
 * for each seed; a candidate scores +2 per watched seed and +1 per watch-list seed that recommends it.
 * Already-tracked titles and other languages are dropped; the best 30 are shuffled and 14 sent.
 */
export class LibraryStrategy implements RecommendationStrategy {
  constructor(private readonly tmdb: TmdbClient) {}

  async recommend(library: TrackedRow[], mediaType: MediaType, rng: Rng): Promise<TitleSummary[]> {
    const tracked = new Set(library.map((r) => `${r.media_type}:${r.tmdb_id}`));
    const languages = topLanguages(library);
    const seeds = [
      ...shuffle(
        library.filter((r) => r.status === 'watched'),
        rng,
      ).slice(0, 10),
      ...shuffle(
        library.filter((r) => r.status === 'watchlist'),
        rng,
      ).slice(0, 5),
    ];
    const scores = new Map<number, { item: TitleSummary; score: number }>();
    const answers = await Promise.allSettled(
      seeds.map(async (seed) => ({
        seed,
        page: await this.tmdb.recommendations(seed.media_type, seed.tmdb_id),
      })),
    );
    for (const a of answers) {
      if (a.status !== 'fulfilled') continue;
      const { seed, page } = a.value;
      for (const raw of page.results) {
        const type = (
          raw.media_type === 'movie' || raw.media_type === 'tv' ? raw.media_type : seed.media_type
        ) as MediaType;
        if (type !== mediaType || tracked.has(`${type}:${raw.id}`)) continue;
        if (languages.size > 0 && raw.original_language && !languages.has(raw.original_language)) continue;
        const entry = scores.get(raw.id) ?? { item: toSummary(raw, type), score: 0 };
        entry.score += seed.status === 'watched' ? 2 : 1;
        scores.set(raw.id, entry);
      }
    }
    const best = [...scores.values()].sort((a, b) => b.score - a.score).slice(0, POOL);
    return shuffle(best, rng)
      .slice(0, PER_LIST)
      .map((e) => e.item);
  }
}

/** For a brand-new user: what is popular this week. */
export class TrendingStrategy implements RecommendationStrategy {
  constructor(private readonly tmdb: TmdbClient) {}

  async recommend(_library: TrackedRow[], mediaType: MediaType, rng: Rng): Promise<TitleSummary[]> {
    const page = await this.tmdb.trending(mediaType);
    return shuffle(
      page.results.map((r) => toSummary(r, mediaType)),
      rng,
    ).slice(0, PER_LIST);
  }
}

export class RecommendationService {
  constructor(
    private readonly items: TrackingRepository,
    private readonly library: RecommendationStrategy,
    private readonly trending: RecommendationStrategy,
    private readonly rng: Rng = Math.random,
  ) {}

  async forUser(userId: number): Promise<RecommendationsResponse> {
    const rows = this.items.list(userId);
    const strategy = rows.length > 0 ? this.library : this.trending;
    const [movies, shows] = await Promise.all([
      strategy.recommend(rows, 'movie', this.rng),
      strategy.recommend(rows, 'tv', this.rng),
    ]);
    return { movies, shows, basis: rows.length > 0 ? 'library' : 'trending' };
  }
}
