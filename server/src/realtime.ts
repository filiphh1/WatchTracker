// Real-time synchronisation across a user's devices with Socket.IO.
//
//   change on device A → service publishes a DomainEvent on the EventBus → this module forwards a small
//   "something changed" message to the room "user:<id>" → every open device of that user (and no one else)
//   re-fetches the affected data from the API.
//
// The connection is authenticated with the same session cookie as the API, and only accepted from the
// app's own origin (protects against cross-site WebSocket hijacking).
import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import type { AppContext } from './context.js';
import { readSessionToken } from './http/middleware.js';
import type { DomainEvent } from './lib/event-bus.js';
import { logger } from './logger.js';

/** What clients receive. Deliberately no data: clients re-fetch, the server stays the source of truth. */
export type ChangeMessage =
  { scope: 'tracking'; itemId?: number } | { scope: 'account' } | { scope: 'universes' };

const room = (userId: number) => `user:${userId}`;

export function attachRealtime(httpServer: HttpServer, ctx: AppContext): Server {
  const appOrigin = new URL(ctx.config.appUrl).origin;

  const io = new Server(httpServer, {
    path: '/socket.io',
    serveClient: false,
    // Clients only receive messages, so anything large coming in is refused (memory-exhaustion guard).
    maxHttpBufferSize: 10_000,
    // Leave other WebSocket upgrades alone (Vite's hot reload shares the server in development).
    destroyUpgrade: false,
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      const proto = 'encrypted' in req.socket && req.socket.encrypted ? 'https' : 'http';
      const sameHost = origin === `${proto}://${req.headers.host}`;
      callback(null, !origin || origin === appOrigin || sameHost);
    },
  });

  // Handshake = login check: no valid session cookie, no connection.
  io.use((socket, next) => {
    const found = ctx.auth.authenticate(readSessionToken(socket.request.headers.cookie));
    if (!found) return next(new Error('unauthorized'));
    socket.data.userId = found.user.id;
    socket.data.sessionId = found.sessionId;
    next();
  });

  io.on('connection', (socket: Socket) => {
    void socket.join(room(socket.data.userId as number));
  });

  ctx.events.subscribe((event: DomainEvent) => {
    switch (event.type) {
      case 'tracking.changed':
        io.to(room(event.userId)).emit('change', {
          scope: 'tracking',
          itemId: event.itemId,
        } satisfies ChangeMessage);
        break;
      case 'account.changed':
        io.to(room(event.userId)).emit('change', { scope: 'account' } satisfies ChangeMessage);
        break;
      case 'universes.changed':
        io.to(room(event.userId)).emit('change', { scope: 'universes' } satisfies ChangeMessage);
        break;
      case 'sessions.revoked':
        void disconnectEndedSessions(event.userId);
        break;
    }
  });

  /** After a logout or password change, close the live connections whose session no longer exists. */
  async function disconnectEndedSessions(userId: number) {
    for (const socket of await io.in(room(userId)).fetchSockets()) {
      if (!ctx.repos.sessions.find(socket.data.sessionId as string)) {
        socket.emit('session-ended');
        socket.disconnect(true);
      }
    }
  }

  logger.debug('Real-time sync ready on /socket.io');
  return io;
}
