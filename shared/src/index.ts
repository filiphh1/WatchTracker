// Types and constants shared by the server and the client.
// Kept small on purpose: only things both sides must agree on.

export const MEDIA_TYPES = ['movie', 'tv'] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];

export const TRACK_STATUSES = ['watchlist', 'watched'] as const;
export type TrackStatus = (typeof TRACK_STATUSES)[number];

export function isMediaType(value: unknown): value is MediaType {
  return typeof value === 'string' && (MEDIA_TYPES as readonly string[]).includes(value);
}

export interface HealthResponse {
  ok: true;
  version: string;
}

export * from './auth.js';
export * from './catalog.js';
