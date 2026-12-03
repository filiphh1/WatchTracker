// Composition root: creates every repository and service once and wires them together
// (dependency injection by hand). Tests replace parts (clock, mailer, …) through `overrides`.
import { SmtpMailer, type Mailer } from './adapters/mail/mailer.js';
import { WebPushChannel, webPushSender, type PushSender } from './adapters/push/push-channel.js';
import { LocalDiskStorage, type StorageService } from './adapters/storage/storage.js';
import { TmdbClient } from './adapters/tmdb/tmdb-client.js';
import type { Config } from './config.js';
import type { Db } from './db/connection.js';
import { EventBus } from './lib/event-bus.js';
import { CacheRepository } from './repositories/cache-repository.js';
import { EmailTokenRepository } from './repositories/email-token-repository.js';
import { MediaRepository } from './repositories/media-repository.js';
import { NotificationRepository } from './repositories/notification-repository.js';
import { SessionRepository } from './repositories/session-repository.js';
import { TrackingRepository } from './repositories/tracking-repository.js';
import { UniverseRepository } from './repositories/universe-repository.js';
import { UserRepository } from './repositories/user-repository.js';
import { AccountMailService } from './services/account-mail-service.js';
import { AuthService, type Clock } from './services/auth-service.js';
import { CatalogService } from './services/catalog-service.js';
import { DigestService } from './services/digest-service.js';
import { LibraryService } from './services/library-service.js';
import { MediaService } from './services/media-service.js';
import { NotificationService } from './services/notification-service.js';
import { PasswordHasher } from './services/password-hasher.js';
import {
  LibraryStrategy,
  RecommendationService,
  TrendingStrategy,
  type Rng,
} from './services/recommendation-service.js';
import { ShowProgressService } from './services/show-progress-service.js';
import { TrackingService } from './services/tracking-service.js';
import { UniverseService } from './services/universe-service.js';
import { UpcomingService } from './services/upcoming-service.js';

export interface ContextOverrides {
  clock?: Clock;
  passwordHasher?: PasswordHasher;
  mailer?: Mailer;
  /** Replaces the network call to TMDB (tests). */
  tmdbFetch?: typeof fetch;
  storage?: StorageService;
  /** Replaces the real Web Push delivery (tests). */
  pushSender?: PushSender;
  /** Random numbers for recommendations (tests make them repeatable). */
  rng?: Rng;
}

export function buildContext(config: Config, db: Db, overrides: ContextOverrides = {}) {
  const clock = overrides.clock ?? (() => new Date());
  // Observer: services publish domain events here; the real-time layer subscribes.
  const events = new EventBus();
  const repos = {
    users: new UserRepository(db),
    sessions: new SessionRepository(db),
    emailTokens: new EmailTokenRepository(db),
    cache: new CacheRepository(db),
    tracking: new TrackingRepository(db),
    media: new MediaRepository(db),
    notifications: new NotificationRepository(db),
    universes: new UniverseRepository(db),
  };
  const passwordHasher = overrides.passwordHasher ?? new PasswordHasher(config.env === 'test' ? 4 : 12);
  const mailer = overrides.mailer ?? new SmtpMailer(config.smtp);
  const storage = overrides.storage ?? new LocalDiskStorage(config.uploadsDir);

  const auth = new AuthService(repos.users, repos.sessions, passwordHasher, config, clock, events);
  const accountMail = new AccountMailService(
    repos.users,
    repos.emailTokens,
    auth,
    mailer,
    config.appUrl,
    clock,
    events,
  );
  const tmdb = new TmdbClient(repos.cache, clock, {
    apiKey: config.tmdbApiKey,
    baseUrl: config.tmdbBaseUrl,
    fetchFn: overrides.tmdbFetch,
    retryDelayMs: config.env === 'test' ? 0 : 1000,
  });
  const catalog = new CatalogService(tmdb);
  const showProgress = new ShowProgressService(repos.tracking, catalog, config.timeZone, clock, events);
  const tracking = new TrackingService(repos.tracking, catalog, showProgress, clock, events);
  const mediaService = new MediaService(
    storage,
    repos.media,
    repos.users,
    repos.tracking,
    repos.universes,
    clock,
    events,
  );
  const universes = new UniverseService(repos.universes, catalog, clock, events);
  const upcoming = new UpcomingService(repos.tracking, catalog, config.timeZone, clock);
  // Strategy: Web Push is the delivery channel; without VAPID keys it is switched off.
  const pushSender = overrides.pushSender ?? (config.vapid ? webPushSender(config.vapid) : undefined);
  const push = new WebPushChannel(repos.notifications, pushSender);
  const notifications = new NotificationService(
    repos.notifications,
    repos.tracking,
    catalog,
    push,
    config.timeZone,
    clock,
  );
  const digest = new DigestService(
    repos.users,
    repos.notifications,
    upcoming,
    mailer,
    config.appUrl,
    config.timeZone,
    clock,
  );
  // Strategy: library-based recommendations, or trending titles for a user who tracks nothing yet.
  const recommendations = new RecommendationService(
    repos.tracking,
    new LibraryStrategy(tmdb),
    new TrendingStrategy(tmdb),
    overrides.rng,
  );
  const library = new LibraryService(repos.tracking, tracking, showProgress, catalog);
  return {
    config,
    db,
    clock,
    events,
    repos,
    mailer,
    storage,
    auth,
    accountMail,
    tmdb,
    catalog,
    showProgress,
    tracking,
    mediaService,
    upcoming,
    push,
    notifications,
    digest,
    recommendations,
    library,
    universes,
  };
}

export type AppContext = ReturnType<typeof buildContext>;
