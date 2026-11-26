// The optional weekly "coming up" e-mail. Once per ISO week per user at most
// (claimed in notified_events like push notifications), never empty, only to verified addresses.
import type { UpcomingResponse } from '@watchtracker/shared';
import type { Mailer } from '../adapters/mail/mailer.js';
import { weeklyDigestEmail } from '../adapters/mail/templates.js';
import { isoWeek } from '../domain/dates.js';
import { todayIn } from '../domain/show-progress.js';
import { logger } from '../logger.js';
import type { NotificationRepository } from '../repositories/notification-repository.js';
import type { UserRepository } from '../repositories/user-repository.js';
import type { Clock } from './auth-service.js';
import type { UpcomingService } from './upcoming-service.js';

export const DIGEST_DAYS = 7;

export class DigestService {
  constructor(
    private readonly users: UserRepository,
    private readonly notifications: NotificationRepository,
    private readonly upcoming: UpcomingService,
    private readonly mailer: Mailer,
    private readonly appUrl: string,
    private readonly timeZone: string,
    private readonly clock: Clock,
  ) {}

  /** Sends this week's digest to every user who asked for it. Safe to run more than once a week. */
  async run(): Promise<{ sent: number }> {
    const week = isoWeek(todayIn(this.timeZone, this.clock()));
    let sent = 0;
    for (const user of this.users.withWeeklyDigest()) {
      const key = `digest:${week}`;
      try {
        const coming = this.withinDays(await this.upcoming.forUser(user.id));
        if (coming.shows.length + coming.movies.length === 0) continue; // never send an empty e-mail
        if (!this.notifications.claim(user.id, key, this.clock().toISOString())) continue; // already sent this week
        try {
          await this.mailer.send(weeklyDigestEmail(user.email, user.username, coming, this.appUrl));
          sent++;
        } catch (err) {
          this.notifications.release(user.id, key); // try again at the next run
          throw err;
        }
      } catch (err) {
        logger.warn(`Weekly digest could not be sent to a user: ${(err as Error).message}`);
      }
    }
    return { sent };
  }

  private withinDays(u: UpcomingResponse): UpcomingResponse {
    return {
      shows: u.shows.filter((s) => s.daysUntil <= DIGEST_DAYS),
      movies: u.movies.filter((m) => m.daysUntil <= DIGEST_DAYS),
    };
  }
}
