// Builds the Express application. Kept separate from index.ts (which opens the port)
// so it can also be created in memory, without opening a network port.
import fs from 'node:fs';
import path from 'node:path';
import express, { type ErrorRequestHandler, type RequestHandler } from 'express';
import helmet from 'helmet';
import type { ApiError, HealthResponse } from '@watchtracker/shared';
import type { AppContext } from './context.js';
import { HttpError } from './http/errors.js';
import { DEFAULT_RATE_LIMITS, loadSession, sameOriginOnly, type RateLimits } from './http/middleware.js';
import { logger } from './logger.js';
import { accountRoutes } from './routes/account-routes.js';
import { authRoutes } from './routes/auth-routes.js';
import { catalogRoutes } from './routes/catalog-routes.js';
import { mediaRoutes } from './routes/media-routes.js';
import { pushRoutes } from './routes/push-routes.js';
import { recommendationRoutes } from './routes/recommendation-routes.js';
import { universeRoutes } from './routes/universe-routes.js';
import { trackingRoutes } from './routes/tracking-routes.js';

export const APP_VERSION = '1.0.0';

export interface AppDeps {
  ctx: AppContext;
  rateLimits?: RateLimits;
  /** Development only: Vite middleware that serves the React app with hot reload. */
  devFrontend?: RequestHandler;
}

export function createApp({ ctx, rateLimits = DEFAULT_RATE_LIMITS, devFrontend }: AppDeps): express.Express {
  const { config } = ctx;
  const app = express();
  app.disable('x-powered-by');
  // Behind a TLS-terminating proxy (Caddy, Tailscale Serve) the client IP and protocol come from X-Forwarded-*.
  if (config.isProduction && !config.https) app.set('trust proxy', 1);

  app.use(
    helmet({
      // Vite's dev server injects inline scripts, so the CSP is enforced everywhere except development.
      contentSecurityPolicy:
        config.env === 'development'
          ? false
          : {
              directives: {
                defaultSrc: ["'self'"],
                imgSrc: ["'self'", 'data:', 'blob:', 'https://image.tmdb.org'],
                connectSrc: ["'self'", 'ws:', 'wss:'],
                scriptSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'"],
                workerSrc: ["'self'"],
                frameAncestors: ["'none'"],
                upgradeInsecureRequests: config.https ? [] : null,
              },
            },
      // HSTS only makes sense when we actually serve HTTPS.
      strictTransportSecurity: config.https,
    }),
  );

  // Used by the Docker health check; no authentication, reveals nothing sensitive.
  app.get('/health', (_req, res) => {
    const body: HealthResponse = { ok: true, version: APP_VERSION };
    res.json(body);
  });

  // API middleware chain: same-origin guard → JSON body → session lookup → routes.
  const api = express.Router();
  api.use(sameOriginOnly(new URL(config.appUrl).origin));
  api.use(express.json({ limit: '100kb' }));
  api.use(loadSession(ctx.auth));
  api.use('/auth', authRoutes(ctx, rateLimits));
  const media = mediaRoutes(ctx);
  api.use('/account', media.account);
  api.use('/account', accountRoutes(ctx));
  api.use('/catalog', catalogRoutes(ctx, rateLimits));
  api.use('/tracking', media.tracking);
  api.use('/tracking', trackingRoutes(ctx));
  api.use('/media', media.media);
  api.use('/push', pushRoutes(ctx));
  api.use('/recommendations', recommendationRoutes(ctx));
  api.use('/universes', universeRoutes(ctx));
  // Unknown API routes answer JSON 404 instead of falling through to the web app.
  api.use((_req, res) => {
    res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' } satisfies ApiError);
  });
  app.use('/api', api);

  // Development: Vite serves the React app. Production: serve the build, index.html for client routes.
  if (devFrontend) {
    app.use(devFrontend);
  } else if (fs.existsSync(path.join(config.clientDist, 'index.html'))) {
    app.use(express.static(config.clientDist, { index: false, maxAge: '1h' }));
    app.get(/^\/(?!api\/|socket\.io\/).*/, (_req, res) => {
      res.sendFile(path.join(config.clientDist, 'index.html'));
    });
  }

  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof HttpError) {
      const body: ApiError = { error: err.message, code: err.code, fields: err.fields };
      return void res.status(err.status).json(body);
    }
    // Errors from body parsing etc. carry a status; their message is only shown if marked safe (expose).
    const status =
      typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
    if (status >= 500) logger.error('Unhandled error', err);
    const message =
      status >= 500 ? 'Internal server error' : err.expose ? String(err.message) : 'Bad request';
    res.status(status).json({ error: message } satisfies ApiError);
  };
  app.use(errorHandler);

  return app;
}
