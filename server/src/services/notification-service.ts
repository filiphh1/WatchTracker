// The Scheduler checks every hour whether a tracked show got a new episode or a
// watch-list movie was released, and notifies the user's devices — each event exactly once.
//
//   * Look-back window of 2 days: if the server was down at the usual time, the next run catches up.
//   * Only events on or after the day the title was added (adding an old show does not fire old episodes).
//   * Idempotent: an event is claimed in `notified_events` before sending; released again if no device got it.
import type { PushPayload } from '@watchtracker/shared';
import type { NotificationChannel } from '../adapters/push/push-channel.js';
import { addDays } from '../domain/dates.js';
import { todayIn } from '../domain/show-progress.js';
import { logger } from '../logger.js';
import type { NotificationRepository } from '../repositories/notification-repository.js';
import type { TrackingRepository } from '../repositories/tracking-repository.js';
import type { Clock } from './auth-service.js';
import type { CatalogService } from './catalog-service.js';

export const LOOKBACK_DAYS = 2;

interface PendingEvent {
  key: string;
  payload: PushPayload;
}

export class NotificationService {
  constructor(
    private readonly repo: NotificationRepository,
    private readonly items: TrackingRepository,
    private readonly catalog: CatalogService,
    private readonly push: NotificationChannel,
    private readonly timeZone: string,
    private readonly clock: Clock,
  ) {}

  /** One run of the job for every user with at least one device. Safe to call any number of times. */
  async run(): Promise<{ users: number; sent: number }> {
    let sent = 0;
    const users = this.repo.usersWithSubscriptions();
    for (const userId of users) {
      try {
        sent += await this.runForUser(userId);
      } catch (err) {
        logger.warn(`Notification check failed for a user: ${(err as Error).message}`);
      }
    }
    return { users: users.length, sent };
  }

  async runForUser(userId: number): Promise<number> {
    const settings = this.repo.settings(userId);
    if (!settings.episodes && !settings.releases) return 0;
    let sent = 0;
    for (const event of await this.eventsFor(userId, settings)) {
      if (!this.repo.claim(userId, event.key, this.clock().toISOString())) continue; // already sent
      const delivered = await this.push.send(userId, event.payload);
      if (delivered > 0) sent++;
      else this.repo.release(userId, event.key); // nobody got it: try again next run
    }
    return sent;
  }

  /** Sends a test notification to the user's own devices only. */
  test(userId: number): Promise<number> {
    return this.push.send(userId, {
      title: 'WatchTracker',
      body: 'Test notification — notifications work on this device.',
      url: '/profile',
      tag: 'test',
    });
  }

  private async eventsFor(userId: number, settings: { episodes: boolean; releases: boolean }) {
    const today = todayIn(this.timeZone, this.clock());
    const from = addDays(today, -LOOKBACK_DAYS);
    const events: PendingEvent[] = [];

    const rows = this.items
      .list(userId)
      .filter((r) =>
        r.media_type === 'tv' ? settings.episodes : settings.releases && r.status === 'watchlist',
      );
    const results = await Promise.allSettled(
      rows.map(async (row) => ({
        row,
        d: await this.catalog.details(row.media_type, row.tmdb_id, { fresh: true }),
      })),
    );

    for (const r of results) {
      if (r.status !== 'fulfilled') continue;
      const { row, d } = r.value;
      const addedDay = todayIn(this.timeZone, new Date(row.added_at));
      const inWindow = (date: string | null): date is string =>
        !!date && date >= from && date <= today && date >= addedDay;

      if (row.media_type === 'tv') {
        // TMDB's "last" and "next" episode cover everything that can air within the window.
        for (const ep of [d.lastEpisode, d.nextEpisode]) {
          if (!ep || !inWindow(ep.airDate)) continue;
          const code = `S${ep.seasonNumber}E${ep.episodeNumber}`;
          events.push({
            key: `ep:${row.tmdb_id}:${code}`,
            payload: {
              title: `New episode: ${row.title}`,
              body: `${code} · ${ep.name}`,
              url: `/title/tv/${row.tmdb_id}`,
              tag: `ep:${row.tmdb_id}:${code}`,
            },
          });
        }
      } else if (inWindow(d.releaseDate)) {
        events.push({
          key: `release:movie:${row.tmdb_id}`,
          payload: {
            title: `Now released: ${row.title}`,
            body: 'A movie on your watch list is out.',
            url: `/title/movie/${row.tmdb_id}`,
            tag: `release:${row.tmdb_id}`,
          },
        });
      }
    }
    // The same episode can be both "last" and "next" on the release day: keep one.
    return [...new Map(events.map((e) => [e.key, e])).values()];
  }
}
