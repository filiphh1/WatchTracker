// Track episodes and seasons. Combines TMDB's episode list with the user's ticks, applies the
// show-status rule (domain/show-progress.ts) and saves the derived status after every change.
import type { EpisodesResponse, SeasonState, ShowProgress } from '@watchtracker/shared';
import {
  airedEpisodes,
  computeProgress,
  isAired,
  keyOf,
  todayIn,
  type EpisodeKey,
} from '../domain/show-progress.js';
import type { GetOptions } from '../adapters/tmdb/tmdb-client.js';
import { badRequest, notFound } from '../http/errors.js';
import { EventBus } from '../lib/event-bus.js';
import { logger } from '../logger.js';
import {
  toTrackedItem,
  type TrackedRow,
  type TrackingRepository,
} from '../repositories/tracking-repository.js';
import type { Clock } from './auth-service.js';

// Changes (ticks, "mark watched", imports) and the nightly re-check wait for current TMDB data; views may
// use an expired cached copy, so they never wait for TMDB.
const FRESH: GetOptions = { fresh: true };
import type { CatalogService } from './catalog-service.js';

export class ShowProgressService {
  constructor(
    private readonly items: TrackingRepository,
    private readonly catalog: CatalogService,
    private readonly timeZone: string,
    private readonly clock: Clock,
    private readonly events: EventBus = new EventBus(),
  ) {}

  today(): string {
    return todayIn(this.timeZone, this.clock());
  }

  /** Full episode list with tick state, plus the derived progress. Saves the status if it changed. */
  async episodes(userId: number, id: number): Promise<EpisodesResponse> {
    const row = this.ownShow(userId, id);
    const seasons = await this.catalog.allSeasons(row.tmdb_id);
    const ticks = this.items.watchedEpisodes(row.id);
    const today = this.today();
    const progress = this.apply(row, computeProgress(seasons, ticks, today));
    const ticked = new Set(ticks.map(keyOf));

    const seasonStates: SeasonState[] = seasons.map((s) => {
      const episodes = s.episodes.map((e) => ({
        ...e,
        aired: isAired(e.airDate, today),
        watched: ticked.has(keyOf({ season: s.seasonNumber, episode: e.episodeNumber })),
      }));
      return {
        seasonNumber: s.seasonNumber,
        name: s.name,
        airedCount: episodes.filter((e) => e.aired).length,
        watchedCount: episodes.filter((e) => e.aired && e.watched).length,
        episodes,
      };
    });
    return { item: toTrackedItem(this.items.findOwned(userId, id)!), progress, seasons: seasonStates };
  }

  /** Tick or untick one episode. Only episodes that exist and have aired can be ticked. */
  async setEpisode(userId: number, id: number, season: number, episode: number, watched: boolean) {
    const row = this.ownShow(userId, id);
    if (watched) {
      const seasons = await this.catalog.allSeasons(row.tmdb_id, FRESH);
      const ep = seasons
        .find((s) => s.seasonNumber === season)
        ?.episodes.find((e) => e.episodeNumber === episode);
      if (!ep) throw notFound('This episode does not exist');
      if (!isAired(ep.airDate, this.today())) throw badRequest('This episode has not aired yet');
    }
    this.items.setEpisodes(row.id, [{ season, episode }], watched, this.now());
    this.changed(userId, id);
    return this.episodes(userId, id);
  }

  /** Tick every aired episode of a season, or untick the whole season. */
  async setSeason(userId: number, id: number, season: number, watched: boolean) {
    const row = this.ownShow(userId, id);
    const seasons = await this.catalog.allSeasons(row.tmdb_id, FRESH);
    const s = seasons.find((x) => x.seasonNumber === season);
    if (!s) throw notFound('This season does not exist');
    const episodes: EpisodeKey[] = watched
      ? airedEpisodes([s], this.today())
      : s.episodes.map((e) => ({ season, episode: e.episodeNumber }));
    this.items.setEpisodes(row.id, episodes, watched, this.now());
    this.changed(userId, id);
    return this.episodes(userId, id);
  }

  /** CSV import / migration: ticks the given episodes that exist and have aired; others are ignored. */
  async importTicks(userId: number, id: number, episodes: EpisodeKey[]): Promise<number> {
    const row = this.ownShow(userId, id);
    const aired = new Set(
      airedEpisodes(await this.catalog.allSeasons(row.tmdb_id, FRESH), this.today()).map(keyOf),
    );
    const valid = episodes.filter((e) => aired.has(keyOf(e)));
    this.items.setEpisodes(row.id, valid, true, this.now());
    this.changed(userId, id);
    await this.episodes(userId, id); // re-derive and save the status
    return valid.length;
  }

  /** "Mark as watched" for a show = tick every aired episode. */
  async markWatched(userId: number, id: number) {
    const row = this.ownShow(userId, id);
    const aired = airedEpisodes(await this.catalog.allSeasons(row.tmdb_id, FRESH), this.today());
    if (aired.length === 0) throw badRequest('No episode of this show has aired yet');
    this.items.setEpisodes(row.id, aired, true, this.now());
    this.changed(userId, id);
    return this.episodes(userId, id);
  }

  /**
   * "Undo watched" for a show clears its ticks. Because the status is derived from the ticks,
   * only changing the status would be reverted at the next re-check.
   */
  async unwatch(userId: number, id: number) {
    const row = this.ownShow(userId, id);
    this.items.clearEpisodes(row.id);
    this.changed(userId, id);
    return this.episodes(userId, id);
  }

  /**
   * Re-checks all of one user's shows (used when lists are shown). Failures (e.g. TMDB down) leave
   * that show as it was. Returns the progress of every show that could be checked. Uses cached TMDB data
   * even if expired (refreshed in the background), so opening a list never waits for TMDB.
   */
  async refreshUser(userId: number): Promise<Map<number, ShowProgress>> {
    return this.refreshRows(this.items.list(userId, { mediaType: 'tv' }));
  }

  /** Daily job: re-check every show of every user (a new episode moves a watched show back). */
  async refreshAll(): Promise<{ checked: number; changed: number }> {
    const rows = this.items.allShows();
    const before = new Map(rows.map((r) => [r.id, r.status]));
    const result = await this.refreshRows(rows, FRESH);
    let changed = 0;
    for (const [id, p] of result) if (before.get(id) !== p.status) changed++;
    return { checked: result.size, changed };
  }

  private async refreshRows(rows: TrackedRow[], opts?: GetOptions): Promise<Map<number, ShowProgress>> {
    const today = this.today();
    // All in parallel; the TMDB adapter's concurrency limit and cache keep this safe for hundreds of shows.
    const settled = await Promise.allSettled(
      rows.map(async (row) => {
        const seasons = await this.catalog.allSeasons(row.tmdb_id, opts);
        return [
          row.id,
          this.apply(row, computeProgress(seasons, this.items.watchedEpisodes(row.id), today)),
        ] as const;
      }),
    );
    const out = new Map<number, ShowProgress>();
    for (const s of settled) {
      if (s.status === 'fulfilled') out.set(s.value[0], s.value[1]);
      else logger.warn(`Could not refresh a show: ${String((s.reason as Error)?.message ?? s.reason)}`);
    }
    return out;
  }

  /** Saves the derived status if it differs from the stored one. */
  private apply(row: TrackedRow, progress: ShowProgress): ShowProgress {
    if (row.status !== progress.status) {
      this.items.setStatus(row.user_id, row.id, progress.status, this.now());
      this.changed(row.user_id, row.id); // e.g. a new episode aired: the user's devices update
    }
    return progress;
  }

  private ownShow(userId: number, id: number): TrackedRow {
    const row = this.items.findOwned(userId, id);
    if (!row) throw notFound();
    if (row.media_type !== 'tv') throw badRequest('Only shows have episodes');
    return row;
  }

  private changed(userId: number, itemId: number): void {
    this.events.publish({ type: 'tracking.changed', userId, itemId });
  }

  private now(): string {
    return this.clock().toISOString();
  }
}
