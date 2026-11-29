// Upload a profile picture or a custom cover for a tracked title. Images are validated and
// re-encoded (image-service), stored through the StorageService and served only to their owner.
import type { PublicUser, TrackedItem } from '@watchtracker/shared';
import type { StorageService, StoredFile } from '../adapters/storage/storage.js';
import { newImageKey } from '../adapters/storage/storage.js';
import { notFound } from '../http/errors.js';
import { EventBus } from '../lib/event-bus.js';
import { logger } from '../logger.js';
import type { MediaRepository } from '../repositories/media-repository.js';
import { toTrackedItem, type TrackingRepository } from '../repositories/tracking-repository.js';
import type { UniverseRepository } from '../repositories/universe-repository.js';
import { toPublicUser, type UserRepository } from '../repositories/user-repository.js';
import type { Clock } from './auth-service.js';
import { processImage } from './image-service.js';

export class MediaService {
  constructor(
    private readonly storage: StorageService,
    private readonly media: MediaRepository,
    private readonly users: UserRepository,
    private readonly items: TrackingRepository,
    private readonly universes: UniverseRepository,
    private readonly clock: Clock,
    private readonly events: EventBus = new EventBus(),
  ) {}

  async setAvatar(userId: number, upload: Buffer): Promise<PublicUser> {
    const key = await this.store(upload, 'avatar');
    const old = this.users.setAvatarKey(userId, key, this.clock().toISOString());
    await this.discard(old);
    this.events.publish({ type: 'account.changed', userId });
    return toPublicUser(this.users.findById(userId)!);
  }

  async removeAvatar(userId: number): Promise<PublicUser> {
    await this.discard(this.users.setAvatarKey(userId, null, this.clock().toISOString()));
    this.events.publish({ type: 'account.changed', userId });
    return toPublicUser(this.users.findById(userId)!);
  }

  async setCover(userId: number, itemId: number, upload: Buffer): Promise<TrackedItem> {
    if (!this.items.findOwned(userId, itemId)) throw notFound();
    const key = await this.store(upload, 'cover');
    await this.discard(this.items.setCoverKey(userId, itemId, key));
    this.events.publish({ type: 'tracking.changed', userId, itemId });
    return toTrackedItem(this.items.findOwned(userId, itemId)!);
  }

  async removeCover(userId: number, itemId: number): Promise<TrackedItem> {
    if (!this.items.findOwned(userId, itemId)) throw notFound();
    await this.discard(this.items.setCoverKey(userId, itemId, null));
    this.events.publish({ type: 'tracking.changed', userId, itemId });
    return toTrackedItem(this.items.findOwned(userId, itemId)!);
  }

  /** A universe's own cover image (poster shape). */
  async setUniverseCover(userId: number, universeId: number, upload: Buffer): Promise<void> {
    if (!this.universes.findOwned(userId, universeId)) throw notFound();
    const key = await this.store(upload, 'cover');
    await this.discard(this.universes.setCoverKey(userId, universeId, key));
    this.events.publish({ type: 'universes.changed', userId });
  }

  async removeUniverseCover(userId: number, universeId: number): Promise<void> {
    if (!this.universes.findOwned(userId, universeId)) throw notFound();
    await this.discard(this.universes.setCoverKey(userId, universeId, null));
    this.events.publish({ type: 'universes.changed', userId });
  }

  /** Owner-only read. Somebody else's key looks exactly like a missing one (404). */
  async read(userId: number, key: string): Promise<StoredFile> {
    if (!this.media.ownsKey(userId, key)) throw notFound();
    const file = await this.storage.get(key);
    if (!file) throw notFound();
    return file;
  }

  /** Deletes a file that is no longer referenced (best effort: a leftover file is harmless). */
  async discard(key: string | null): Promise<void> {
    if (!key) return;
    try {
      await this.storage.delete(key);
    } catch (err) {
      logger.warn('Could not delete an old image file', err);
    }
  }

  private async store(upload: Buffer, kind: 'avatar' | 'cover'): Promise<string> {
    const image = await processImage(upload, kind); // throws 415 for anything that is not a real image
    const key = newImageKey();
    await this.storage.put(key, image, 'image/webp');
    return key;
  }
}
