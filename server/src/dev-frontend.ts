// Development only: runs Vite inside Express so the whole app is served on one port
// with hot reload. Never loaded in production (Vite is not installed in the image).
import type { Server } from 'node:http';
import path from 'node:path';
import type { RequestHandler } from 'express';

export async function createDevFrontend(httpServer: Server): Promise<RequestHandler> {
  const { createServer } = await import('vite');
  const vite = await createServer({
    configFile: path.resolve('client', 'vite.config.ts'),
    server: { middlewareMode: true, hmr: { server: httpServer } },
    appType: 'spa',
  });
  return vite.middlewares;
}
