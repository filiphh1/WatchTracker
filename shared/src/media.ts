// Basic constants. In their own module so other shared modules can import them without a cycle.

export const MEDIA_TYPES = ['movie', 'tv'] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];

export const TRACK_STATUSES = ['watchlist', 'watched'] as const;
export type TrackStatus = (typeof TRACK_STATUSES)[number];

export function isMediaType(value: unknown): value is MediaType {
  return typeof value === 'string' && (MEDIA_TYPES as readonly string[]).includes(value);
}
