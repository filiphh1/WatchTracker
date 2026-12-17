// Entry point: load config, build the app, open the HTTP or HTTPS port.
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { createApp } from './app.js';
import { ConfigError, loadConfig } from './config.js';
import { buildContext } from './context.js';
import { openDatabase } from './db/connection.js';
import { migrate } from './db/migrate.js';
import { createDevFrontend } from './dev-frontend.js';
import { logger } from './logger.js';
import { attachRealtime } from './realtime.js';
import { startScheduler } from './scheduler.js';

async function main(): Promise<void> {
  let config;
  try {
    config = loadConfig();
  } catch (err) {
    if (err instanceof ConfigError) {
      logger.error(err.message);
      process.exit(1);
    }
    throw err;
  }

  fs.mkdirSync(config.dataDir, { recursive: true });
  const db = openDatabase(config.dbPath);
  const applied = migrate(db);
  if (applied.length > 0) logger.info(`Applied database migrations: ${applied.join(', ')}`);

  // The server is created first and the app attached afterwards, because the dev frontend
  // needs the server for its hot-reload WebSocket.
  const server = config.https
    ? https.createServer({
        cert: fs.readFileSync(path.join(config.certDir, 'server-cert.pem')),
        key: fs.readFileSync(path.join(config.certDir, 'server-key.pem')),
      })
    : http.createServer();

  const devFrontend = config.env === 'development' ? await createDevFrontend(server) : undefined;
  const ctx = buildContext(config, db);
  const app = createApp({ ctx, devFrontend });
  server.on('request', app);
  const io = attachRealtime(server, ctx);
  // Notifications every hour; status re-check and clean-up every night (and both shortly after start).
  const stopScheduler = startScheduler(ctx);

  // Production: 0.0.0.0 = IPv4 on all interfaces (the Docker health check uses 127.0.0.1).
  // Development: this computer only, because Vite's dev server must never be reachable from the network.
  const host = config.env === 'development' ? '127.0.0.1' : '0.0.0.0';
  server.listen(config.port, host, () => {
    logger.info(
      `WatchTracker ${config.env} listening on ${config.https ? 'https' : 'http'}://${host}:${config.port} (TZ=${config.timeZone})`,
    );
    if (!config.tmdbApiKey) logger.warn('TMDB_API_KEY is not set: search and title details will not work');
    if (!config.vapid) logger.warn('VAPID keys are not set: push notifications are disabled');
    // E-mail links use APP_URL. "https" there while this server speaks plain HTTP (and no proxy is in front,
    // as in development) gives links that cannot open.
    if (!config.https && !config.isProduction && config.appUrl.startsWith('https:'))
      logger.warn(
        `APP_URL starts with https:// but HTTPS=false: links in e-mails will not open. Use http://localhost:${config.port}`,
      );
  });

  const shutdown = (signal: string) => {
    logger.info(`${signal} received, shutting down`);
    stopScheduler();
    // Closes the WebSocket connections and then the HTTP server itself.
    void io.close(() => {
      db.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err: unknown) => {
  logger.error('Failed to start', err);
  process.exit(1);
});
