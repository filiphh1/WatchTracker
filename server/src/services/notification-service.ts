// The Scheduler checks every 10 minutes whether a tracked show got a new episode, a watch-list movie was
// released, or the franchise of a tracked movie got a new film, and notifies the user's devices — each event
// exactly once, at a random time between 09:00 and 21:00 (server time zone) on its day.
//
//   * Look-back window of 2 days: if the server was down at the usual time, the next run catches up.
//   * Only events on or after the day the title was added (adding an old show does not fire old episodes).
//   * Idempotent: an event is claimed in `notified_events` before sending; released again if no device got it.
//   * Franchises: the first check only remembers the films it already has; later additions are announced.
import type { CollectionDetails, PushPayload } from '@watchtracker/shared';
import type { NotificationChannel } from '../adapters/push/push-channel.js';
import { addDays } from '../domain/dates.js';
import { todayIn } from '../domain/show-progress.js';
import { logger } from '../logger.js';
import type { NotificationRepository } from '../repositories/notification-repository.js';
import type { TrackingRepository } from '../repositories/tracking-repository.js';
import type { Clock } from './auth-service.js';
import type { CatalogService } from './catalog-service.js';

export const LOOKBACK_DAYS = 2;
/** Notifications are only sent in this daily window (minutes after local midnight, end exclusive). */
export const SEND_FROM = 9 * 60;
export const SEND_UNTIL = 21 * 60;

interface PendingEvent {
  key: string;
  /** The day the event belongs to (air/release date, or today for an announcement). */
  day: string;
  payload: PushPayload;
  /** Called once the notification reached a device. */
  onSent?: () => void;
}

/** Minutes after local midnight in a time zone. */
export function minutesIn(tz: string, now: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get('hour') * 60 + get('minute');
}

/** A random-looking but fixed moment inside the window for one event of one user on one day. */
export function sendMinute(userId: number, key: string, day: string): number {
  let h = 2166136261; // FNV-1a
  for (const c of `${userId}|${key}|${day}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return SEND_FROM + ((h >>> 0) % (SEND_UNTIL - SEND_FROM));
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
    if (!settings.episodes && !settings.releases && !settings.sequels) return 0;
    const now = this.clock();
    const minute = minutesIn(this.timeZone, now);
    if (minute < SEND_FROM || minute >= SEND_UNTIL) return 0; // nothing at night
    const today = todayIn(this.timeZone, now);
    let sent = 0;
    for (const event of await this.eventsFor(userId, settings)) {
      // Earlier days are overdue; today's events wait for their own moment in the window.
      if (event.day >= today && minute < sendMinute(userId, event.key, today)) continue;
      if (!this.repo.claim(userId, event.key, now.toISOString())) continue; // already sent
      const delivered = await this.push.send(userId, event.payload);
      if (delivered > 0) {
        sent++;
        event.onSent?.();
      } else this.repo.release(userId, event.key); // nobody got it: try again next run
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

  private async eventsFor(
    userId: number,
    settings: { episodes: boolean; releases: boolean; sequels: boolean },
  ) {
    const today = todayIn(this.timeZone, this.clock());
    const from = addDays(today, -LOOKBACK_DAYS);
    const events: PendingEvent[] = [];

    const all = this.items.list(userId);
    const rows = all.filter((r) =>
      r.media_type === 'tv'
        ? settings.episodes
        : settings.sequels || (settings.releases && r.status === 'watchlist'),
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
            day: ep.airDate,
            payload: {
              title: `New episode: ${row.title}`,
              body: `${code} · ${ep.name}`,
              url: `/title/tv/${row.tmdb_id}`,
              tag: `ep:${row.tmdb_id}:${code}`,
            },
          });
        }
      } else if (settings.releases && row.status === 'watchlist' && inWindow(d.releaseDate)) {
        events.push({
          key: `release:movie:${row.tmdb_id}`,
          day: d.releaseDate,
          payload: {
            title: `Now released: ${row.title}`,
            body: 'A movie on your watch list is out.',
            url: `/title/movie/${row.tmdb_id}`,
            tag: `release:${row.tmdb_id}`,
          },
        });
      }
    }
    if (settings.sequels) {
      const collections = new Set<number>();
      for (const r of results)
        if (r.status === 'fulfilled' && r.value.d.collection) collections.add(r.value.d.collection.id);
      const tracked = new Set(all.filter((r) => r.media_type === 'movie').map((r) => r.tmdb_id));
      const settled = await Promise.allSettled(
        [...collections].map((id) => this.catalog.collection(id, { fresh: true })),
      );
      for (const c of settled)
        if (c.status === 'fulfilled')
          events.push(...this.franchiseEvents(userId, c.value, tracked, today, from));
    }

    // The same episode can be both "last" and "next" on the release day: keep one.
    return [...new Map(events.map((e) => [e.key, e])).values()];
  }

  /** New films in a franchise (announced once), and untracked films of it released within the window. */
  private franchiseEvents(
    userId: number,
    c: CollectionDetails,
    tracked: Set<number>,
    today: string,
    from: string,
  ): PendingEvent[] {
    const known = this.repo.knownParts(userId, c.id);
    if (known.size === 0) {
      // First look at this franchise: remember what it has, announce nothing.
      this.repo.rememberParts(
        userId,
        c.id,
        c.parts.map((p) => p.tmdbId),
        this.clock().toISOString(),
      );
      return [];
    }
    const events: PendingEvent[] = [];
    for (const p of c.parts) {
      if (tracked.has(p.tmdbId)) continue; // already on a list: the usual notifications cover it
      const year = p.releaseDate ? ` (${p.releaseDate.slice(0, 4)})` : '';
      const common = {
        url: `/title/movie/${p.tmdbId}?add=1`,
        add: { mediaType: 'movie' as const, tmdbId: p.tmdbId },
      };
      if (!known.has(p.tmdbId))
        events.push({
          key: `sequel-new:${p.tmdbId}`,
          day: today,
          payload: {
            ...common,
            title: `New in ${c.name}`,
            body: `${p.title}${year}`,
            tag: `sequel-new:${p.tmdbId}`,
          },
          onSent: () => this.repo.rememberParts(userId, c.id, [p.tmdbId], this.clock().toISOString()),
        });
      if (p.releaseDate && p.releaseDate >= from && p.releaseDate <= today)
        events.push({
          key: `sequel-out:${p.tmdbId}`,
          day: p.releaseDate,
          payload: {
            ...common,
            title: `Out now: ${p.title}`,
            body: `The new film in ${c.name}.`,
            tag: `sequel-out:${p.tmdbId}`,
          },
        });
    }
    return events;
  }
}
