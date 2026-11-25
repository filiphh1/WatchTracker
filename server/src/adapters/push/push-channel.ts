// Strategy pattern: a NotificationChannel delivers a message to a user's devices. Web Push is one
// strategy; tests use a recording fake; the weekly e-mail digest is another kind of channel.
import type { PushPayload } from '@watchtracker/shared';
import webpush from 'web-push';
import type { Config } from '../../config.js';
import { logger } from '../../logger.js';
import type { NotificationRepository, SubscriptionRow } from '../../repositories/notification-repository.js';

export interface NotificationChannel {
  /** Returns how many devices received the message. */
  send(userId: number, payload: PushPayload): Promise<number>;
}

/** Low-level sender, replaceable in tests. Resolves with the push service's HTTP status. */
export type PushSender = (sub: SubscriptionRow, body: string) => Promise<number>;

/**
 * Push services a subscription may point to. The browser chooses the endpoint, but a malicious client
 * could send any URL; without this list the server could be made to send requests into the home network (SSRF).
 */
const PUSH_HOSTS = [
  /(^|\.)push\.apple\.com$/,
  /^fcm\.googleapis\.com$/,
  /^android\.googleapis\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/,
  /(^|\.)notify\.windows\.com$/,
];

export function isAllowedPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && !url.port && PUSH_HOSTS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
}

export function webPushSender(vapid: NonNullable<Config['vapid']>): PushSender {
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  return async (sub, body) => {
    try {
      const res = await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        body,
        { TTL: 24 * 60 * 60, timeout: 10_000, urgency: 'normal' },
      );
      return res.statusCode;
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status) return status;
      throw err;
    }
  };
}

export class WebPushChannel implements NotificationChannel {
  constructor(
    private readonly repo: NotificationRepository,
    private readonly sender: PushSender | undefined,
  ) {}

  get enabled(): boolean {
    return this.sender !== undefined;
  }

  async send(userId: number, payload: PushPayload): Promise<number> {
    if (!this.sender) return 0;
    const body = JSON.stringify(payload);
    let delivered = 0;
    for (const sub of this.repo.subscriptions(userId)) {
      try {
        const status = await this.sender(sub, body);
        if (status >= 200 && status < 300) delivered++;
        else if (status === 404 || status === 410)
          this.repo.deleteSubscriptionById(sub.id); // device gone
        else logger.warn(`Push service answered ${status}`);
      } catch (err) {
        logger.warn('Push delivery failed', err instanceof Error ? err.message : err);
      }
    }
    return delivered;
  }
}
