// What is coming next — the Upcoming sub-pages.
import type {
  EpisodeRef,
  TitleDetails,
  UpcomingResponse,
  UpcomingShow,
  UpcomingMovie,
} from '@watchtracker/shared';
import { daysBetween } from '../domain/dates.js';
import { todayIn } from '../domain/show-progress.js';
import {
  toTrackedItem,
  type TrackedRow,
  type TrackingRepository,
} from '../repositories/tracking-repository.js';
import type { Clock } from './auth-service.js';
import type { CatalogService } from './catalog-service.js';

type Dated = EpisodeRef & { airDate: string };

/** The earliest of TMDB's "next" and "last" episode that is dated today or later. */
export function nextDatedEpisode(details: TitleDetails, today: string): Dated | null {
  const candidates = [details.nextEpisode, details.lastEpisode].filter(
    (e): e is Dated => !!e?.airDate && e.airDate >= today,
  );
  return candidates.sort((a, b) => a.airDate.localeCompare(b.airDate))[0] ?? null;
}

export class UpcomingService {
  constructor(
    private readonly items: TrackingRepository,
    private readonly catalog: CatalogService,
    private readonly timeZone: string,
    private readonly clock: Clock,
  ) {}

  async forUser(userId: number): Promise<UpcomingResponse> {
    const today = todayIn(this.timeZone, this.clock());
    const rows = this.items.list(userId);
    // TMDB data comes from the cache; the adapter limits concurrency. A failing title is simply left out.
    const results = await Promise.allSettled(
      rows.map(async (row) => ({ row, details: await this.catalog.details(row.media_type, row.tmdb_id) })),
    );
    const shows: UpcomingShow[] = [];
    const movies: UpcomingMovie[] = [];
    for (const r of results) {
      if (r.status !== 'fulfilled') continue;
      const { row, details } = r.value as { row: TrackedRow; details: TitleDetails };
      if (row.media_type === 'tv') {
        // Every tracked show, watched or not: a new season of a finished show is news too.
        const episode = nextDatedEpisode(details, today);
        if (episode)
          shows.push({ item: toTrackedItem(row), episode, daysUntil: daysBetween(today, episode.airDate) });
      } else if (row.status === 'watchlist' && details.releaseDate && details.releaseDate >= today) {
        movies.push({
          item: toTrackedItem(row),
          releaseDate: details.releaseDate,
          daysUntil: daysBetween(today, details.releaseDate),
        });
      }
    }
    shows.sort((a, b) => a.episode.airDate.localeCompare(b.episode.airDate));
    movies.sort((a, b) => a.releaseDate.localeCompare(b.releaseDate));
    return { shows, movies };
  }
}
