// Manage universes. Titles are looked up on TMDB by the server (never trusted from the request).
import { MAX_UNIVERSE_ITEMS, MAX_UNIVERSES, type MediaType, type Universe } from '@watchtracker/shared';
import { conflict, HttpError, notFound } from '../http/errors.js';
import { EventBus } from '../lib/event-bus.js';
import type { UniverseRepository } from '../repositories/universe-repository.js';
import type { Clock } from './auth-service.js';
import type { CatalogService } from './catalog-service.js';

export class UniverseService {
  constructor(
    private readonly repo: UniverseRepository,
    private readonly catalog: CatalogService,
    private readonly clock: Clock,
    private readonly events: EventBus = new EventBus(),
  ) {}

  list(userId: number): Universe[] {
    return this.repo.list(userId);
  }

  get(userId: number, id: number): Universe {
    const u = this.repo.findOwned(userId, id);
    if (!u) throw notFound();
    return u;
  }

  create(userId: number, name: string): Universe {
    if (this.repo.count(userId) >= MAX_UNIVERSES)
      throw new HttpError(400, `At most ${MAX_UNIVERSES} universes`, 'LIMIT_REACHED');
    if (this.repo.findByName(userId, name))
      throw conflict('You already have a universe with this name', { name: 'Name already used' });
    const id = this.repo.create(userId, name, this.now());
    this.changed(userId);
    return this.get(userId, id);
  }

  rename(userId: number, id: number, name: string): Universe {
    this.get(userId, id);
    const same = this.repo.findByName(userId, name);
    if (same && same.id !== id)
      throw conflict('You already have a universe with this name', { name: 'Name already used' });
    this.repo.rename(userId, id, name);
    this.changed(userId);
    return this.get(userId, id);
  }

  /** Returns the cover image key so the caller can delete the file. */
  remove(userId: number, id: number): string | null {
    this.get(userId, id);
    const coverKey = this.repo.delete(userId, id);
    this.changed(userId);
    return coverKey;
  }

  async addItem(userId: number, id: number, mediaType: MediaType, tmdbId: number): Promise<Universe> {
    const universe = this.get(userId, id);
    if (universe.items.length >= MAX_UNIVERSE_ITEMS)
      throw new HttpError(400, `At most ${MAX_UNIVERSE_ITEMS} titles per universe`, 'LIMIT_REACHED');
    if (this.repo.hasItem(id, mediaType, tmdbId)) throw conflict('This title is already in the universe');
    const details = await this.catalog.details(mediaType, tmdbId); // 404 for unknown titles
    this.repo.addItem(
      id,
      { tmdbId, mediaType, title: details.title, posterPath: details.posterPath },
      this.now(),
    );
    this.changed(userId);
    return this.get(userId, id);
  }

  removeItem(userId: number, id: number, itemId: number): Universe {
    if (!this.repo.removeItem(userId, id, itemId)) throw notFound();
    this.changed(userId);
    return this.get(userId, id);
  }

  /** "More in …" on a detail page: the user's universes containing the title, each without the title itself. */
  forTitle(userId: number, mediaType: MediaType, tmdbId: number): Universe[] {
    return this.repo.containing(userId, mediaType, tmdbId).map((u) => ({
      ...u,
      items: u.items.filter((i) => !(i.mediaType === mediaType && i.tmdbId === tmdbId)),
    }));
  }

  private changed(userId: number) {
    this.events.publish({ type: 'universes.changed', userId });
  }

  private now() {
    return this.clock().toISOString();
  }
}
