// The "Scheduler" actor of the use cases: timed background jobs (node-cron), in the configured time zone.
//
//   every hour, minute 5  → new-episode / release notifications (idempotent, so running often is safe)
//   every day, 03:30      → re-check every show's status (a new episode moves a watched show back) + clean-up
//   at start-up (after 30 s) → both, so nothing is missed after downtime
import cron, { type ScheduledTask } from 'node-cron';
import type { AppContext } from './context.js';
import { logger } from './logger.js';

const DAY = 24 * 60 * 60 * 1000;

export function dailyMaintenance(ctx: AppContext) {
  return async () => {
    const result = await ctx.showProgress.refreshAll();
    const now = Date.now();
    ctx.auth.deleteExpiredSessions();
    ctx.accountMail.deleteOldTokens();
    ctx.repos.cache.deleteExpiredBefore(new Date(now - 30 * DAY).toISOString());
    ctx.repos.notifications.deleteOldEvents(new Date(now - 180 * DAY).toISOString());
    logger.info(`Daily maintenance: ${result.checked} shows checked, ${result.changed} changed status`);
  };
}

export function hourlyNotifications(ctx: AppContext) {
  return async () => {
    const { users, sent } = await ctx.notifications.run();
    if (sent > 0) logger.info(`Notifications: ${sent} sent to ${users} user(s)`);
  };
}

export function startScheduler(ctx: AppContext): () => void {
  const safe = (name: string, job: () => Promise<void>) => async () => {
    try {
      await job();
    } catch (err) {
      logger.error(`Job "${name}" failed`, err);
    }
  };
  const notify = safe('notifications', hourlyNotifications(ctx));
  const maintain = safe('daily maintenance', dailyMaintenance(ctx));
  const options = { timezone: ctx.config.timeZone, noOverlap: true };

  const tasks: ScheduledTask[] = [
    cron.schedule('5 * * * *', notify, { ...options, name: 'notifications' }),
    cron.schedule('30 3 * * *', maintain, { ...options, name: 'daily-maintenance' }),
  ];
  const startup = setTimeout(() => void maintain().then(notify), 30_000);
  startup.unref();

  return () => {
    clearTimeout(startup);
    for (const t of tasks) void t.stop();
  };
}
