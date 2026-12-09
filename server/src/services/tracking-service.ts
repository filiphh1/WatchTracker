// Manage lists — add a title, mark watched / undo, remove.
import type { MediaType, TrackStatus, TrackedItem } from '@watchtracker/shared';
import { conflict, notFound } from '../http/errors.js';
import { EventBus } from '../lib/event-bus.js';
import { toTrackedItem, type TrackingRepository } from '../repositories/tracking-repository.js';
import type { Clock } from './auth-service.js';
import type { CatalogService } from './catalog-service.js';
import type { ShowProgressService } from './show-progress-service.js';

export class TrackingService {
  constructor(
    private readonly items: TrackingRepository,
    private readonly catalog: CatalogService,
    private readonly progress: ShowProgressService,
    private readonly clock: Clock,
    private readonly events: EventBus = new EventBus(),
  ) {}

  /**
   * A list. Shows are re-checked first (a new episode moves a watched show back to the watch list),
   * get "episodes left", and the shows watch list is sorted by it — closest to finished first.
   */
  async list(
    userId: number,
    filter: { mediaType?: MediaType; status?: TrackStatus },
  ): Promise<TrackedItem[]> {
    const progress = filter.mediaType === 'movie' ? new Map() : await this.progress.refreshUser(userId);
    const items = this.items.list(userId, filter).map((row) => {
      const item = toTrackedItem(row);
      if (row.media_type !== 'tv') return item;
      const p = progress.get(row.id);
      return { ...item, remaining: p?.remaining ?? null, nextEpisode: p?.nextEpisode ?? null };
    });
    if (filter.mediaType === 'tv' && filter.status === 'watchlist') {
      // Unknown progress (TMDB unreachable) goes last; the sort is stable, so ties keep "newest added first".
      items.sort((a, b) => (a.remaining ?? Infinity) - (b.remaining ?? Infinity));
      // The show watched most recently (last ticked episode) stays on top, so "continue watching" is one tap away.
      const last = this.items.lastTickedShow(userId);
      const i = items.findIndex((x) => x.id === last);
      if (i > 0) items.unshift(...items.splice(i, 1));
    }
    return items;
  }

  /** The user's tracking state for one title (null if not tracked) — used by the detail page. */
  lookup(userId: number, mediaType: MediaType, tmdbId: number): TrackedItem | null {
    const row = this.items.findByTmdb(userId, mediaType, tmdbId);
    return row ? toTrackedItem(row) : null;
  }

  get(userId: number, id: number): TrackedItem {
    const row = this.items.findOwned(userId, id);
    if (!row) throw notFound();
    return toTrackedItem(row);
  }

  /**
   * Adds a title to the watch list. Title, poster, genres and language are taken from TMDB by the
   * server, never from the request, so a client cannot store made-up titles or HTML.
   */
  async add(userId: number, mediaType: MediaType, tmdbId: number, status: TrackStatus = 'watchlist') {
    if (this.items.findByTmdb(userId, mediaType, tmdbId))
      throw conflict('This title is already on your lists');
    const details = await this.catalog.details(mediaType, tmdbId); // 404 if TMDB does not know it
    try {
      const item = toTrackedItem(
        this.items.insert({
          userId,
          tmdbId,
          mediaType,
          title: details.title,
          posterPath: details.posterPath,
          genreIds: details.genreIds,
          originalLanguage: details.originalLanguage,
          status,
          now: this.clock().toISOString(),
        }),
      );
      this.events.publish({ type: 'tracking.changed', userId, itemId: item.id });
      return item;
    } catch (err) {
      // Two devices adding the same title at the same moment: the UNIQUE constraint decides.
      if (err instanceof Error && /UNIQUE/.test(err.message))
        throw conflict('This title is already on your lists');
      throw err;
    }
  }

  /**
   * Mark watched / undo. Movies: the status is set directly. Shows: the status is derived from the
   * episodes, so "watched" ticks every aired episode and "watchlist" clears the ticks.
   */
  async setStatus(userId: number, id: number, status: TrackStatus): Promise<TrackedItem> {
    const row = this.items.findOwned(userId, id);
    if (!row) throw notFound();
    if (row.media_type === 'tv') {
      const res =
        status === 'watched'
          ? await this.progress.markWatched(userId, id)
          : await this.progress.unwatch(userId, id);
      return { ...res.item, remaining: res.progress.remaining, nextEpisode: res.progress.nextEpisode };
    }
    this.items.setStatus(userId, id, status, this.clock().toISOString());
    this.events.publish({ type: 'tracking.changed', userId, itemId: id });
    return this.get(userId, id);
  }

  /** Removes the title and (by cascade) its episode progress. */
  /** Returns the key of the custom cover image (if any) so the caller can delete the file. */
  remove(userId: number, id: number): string | null {
    const coverKey = this.items.findOwned(userId, id)?.custom_cover_key ?? null;
    if (!this.items.delete(userId, id)) throw notFound();
    this.events.publish({ type: 'tracking.changed', userId, itemId: id });
    return coverKey;
  }
}
