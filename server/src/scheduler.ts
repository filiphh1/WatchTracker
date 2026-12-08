// The "Scheduler" actor of the use cases: timed background jobs (node-cron), in the configured time zone.
//
//   every hour, minute 5  → new-episode / release notifications (idempotent, so running often is safe)
//   Monday 08:00          → weekly e-mail digest (opt-in, once per week)
//   every day, 03:00      → consistent copy of the database into DATA_DIR/backups (last 7 kept)
//   every day, 03:30      → re-check every show's status (a new episode moves a watched show back) + clean-up
//   at start-up (after 30 s) → all four, so nothing is missed after downtime (each is once-only by design)
import cron, { type ScheduledTask } from 'node-cron';
import type { AppContext } from './context.js';
import { nightlyBackup } from './db/nightly-backup.js';
import { todayIn } from './domain/show-progress.js';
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

export function databaseBackup(ctx: AppContext) {
  return async () => {
    const day = todayIn(ctx.config.timeZone, ctx.clock());
    const file = await nightlyBackup(ctx.db, ctx.config.dataDir, day);
    if (file) logger.info(`Database backup written: ${file}`);
  };
}

export function hourlyNotifications(ctx: AppContext) {
  return async () => {
    const { users, sent } = await ctx.notifications.run();
    if (sent > 0) logger.info(`Notifications: ${sent} sent to ${users} user(s)`);
  };
}

export function weeklyDigest(ctx: AppContext) {
  return async () => {
    const { sent } = await ctx.digest.run();
    if (sent > 0) logger.info(`Weekly digest sent to ${sent} user(s)`);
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
  const digest = safe('weekly digest', weeklyDigest(ctx));
  const backup = safe('database backup', databaseBackup(ctx));
  const options = { timezone: ctx.config.timeZone, noOverlap: true };

  const tasks: ScheduledTask[] = [
    cron.schedule('5 * * * *', notify, { ...options, name: 'notifications' }),
    cron.schedule('0 3 * * *', backup, { ...options, name: 'database-backup' }),
    cron.schedule('30 3 * * *', maintain, { ...options, name: 'daily-maintenance' }),
    cron.schedule('0 8 * * 1', digest, { ...options, name: 'weekly-digest' }),
  ];
  const startup = setTimeout(() => void backup().then(maintain).then(notify).then(digest), 30_000);
  startup.unref();

  return () => {
    clearTimeout(startup);
    for (const t of tasks) void t.stop();
  };
}
