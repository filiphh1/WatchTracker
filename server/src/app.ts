// Builds the Express application. Kept separate from index.ts (which opens the port)
// so it can also be created in memory, without opening a network port.
import fs from 'node:fs';
import path from 'node:path';
import express, { type ErrorRequestHandler, type RequestHandler } from 'express';
import helmet from 'helmet';
import type { HealthResponse } from '@watchtracker/shared';
import type { Config } from './config.js';
import type { Db } from './db/connection.js';
import { logger } from './logger.js';

export const APP_VERSION = '0.1.0';

export interface AppDeps {
  config: Config;
  db: Db;
  /** Development only: Vite middleware that serves the React app with hot reload. */
  devFrontend?: RequestHandler;
}

export function createApp({ config, devFrontend }: AppDeps): express.Express {
  const app = express();
  app.disable('x-powered-by');
  // Behind a TLS-terminating proxy (Caddy, Tailscale Serve) the client IP comes from X-Forwarded-For.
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
  app.use(express.json({ limit: '100kb' }));

  // Used by the Docker health check; no authentication, reveals nothing sensitive.
  app.get('/health', (_req, res) => {
    const body: HealthResponse = { ok: true, version: APP_VERSION };
    res.json(body);
  });

  // Unknown API routes answer JSON 404 instead of falling through to the web app.
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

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
    const status =
      typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
    if (status >= 500) logger.error('Unhandled error', err);
    res
      .status(status)
      .json({ error: status >= 500 ? 'Internal server error' : String(err.message ?? 'Bad request') });
  };
  app.use(errorHandler);

  return app;
}
