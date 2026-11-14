// Manage lists — add a title, mark watched / undo, remove.
import type { MediaType, TrackStatus, TrackedItem } from '@watchtracker/shared';
import { badRequest, conflict, notFound } from '../http/errors.js';
import { toTrackedItem, type TrackingRepository } from '../repositories/tracking-repository.js';
import type { Clock } from './auth-service.js';
import type { CatalogService } from './catalog-service.js';

export class TrackingService {
  constructor(
    private readonly items: TrackingRepository,
    private readonly catalog: CatalogService,
    private readonly clock: Clock,
  ) {}

  list(userId: number, filter: { mediaType?: MediaType; status?: TrackStatus }): TrackedItem[] {
    return this.items.list(userId, filter).map(toTrackedItem);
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
      return toTrackedItem(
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
    } catch (err) {
      // Two devices adding the same title at the same moment: the UNIQUE constraint decides.
      if (err instanceof Error && /UNIQUE/.test(err.message))
        throw conflict('This title is already on your lists');
      throw err;
    }
  }

  /** Movies: the user sets the status directly. (Shows are derived from episodes: see ShowProgressService.) */
  setMovieStatus(userId: number, id: number, status: TrackStatus): TrackedItem {
    const row = this.items.findOwned(userId, id);
    if (!row) throw notFound();
    if (row.media_type !== 'movie')
      throw badRequest('A show is watched when its episodes are ticked; use the episode actions');
    this.items.setStatus(userId, id, status, this.clock().toISOString());
    return this.get(userId, id);
  }

  /** Removes the title and (by cascade) its episode progress. */
  remove(userId: number, id: number): void {
    if (!this.items.delete(userId, id)) throw notFound();
  }
}
