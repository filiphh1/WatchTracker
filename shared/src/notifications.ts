// Upcoming releases, push subscriptions and notification settings.
import { z } from 'zod';
import type { EpisodeRef } from './catalog.js';
import type { TrackedItem } from './tracking.js';

export interface UpcomingShow {
  item: TrackedItem;
  episode: EpisodeRef & { airDate: string };
  daysUntil: number;
}

export interface UpcomingMovie {
  item: TrackedItem;
  releaseDate: string;
  daysUntil: number;
}

export interface UpcomingResponse {
  /** Every tracked show (watched or not) whose next episode has a date today or later; soonest first. */
  shows: UpcomingShow[];
  /** Watch-list movies releasing today or later; soonest first. */
  movies: UpcomingMovie[];
}

export interface NotificationSettings {
  episodes: boolean;
  releases: boolean;
  /** A new movie in the franchise of a movie the user tracks: announced, and on its release day. */
  sequels: boolean;
  weeklyDigest: boolean;
}

export const notificationSettingsSchema = z
  .object({ episodes: z.boolean(), releases: z.boolean(), sequels: z.boolean(), weeklyDigest: z.boolean() })
  .partial();

/** A browser PushSubscription, as `subscription.toJSON()` returns it. */
export const pushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({
    p256dh: z.string().min(10).max(200),
    auth: z.string().min(4).max(100),
  }),
});
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;

/** What the service worker receives in a push message. */
export interface PushPayload {
  title: string;
  body: string;
  /** Page to open when the notification is tapped (always a path on this site). */
  url: string;
  tag?: string;
  /** A movie the notification offers to add to the Watch List (button where the device supports it). */
  add?: { mediaType: 'movie'; tmdbId: number };
}
