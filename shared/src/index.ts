// Types and constants shared by the server and the client.
// Kept small on purpose: only things both sides must agree on.

export interface HealthResponse {
  ok: true;
  version: string;
}

export * from './media.js';
export * from './auth.js';
export * from './catalog.js';
export * from './tracking.js';
export * from './notifications.js';
export * from './universes.js';
