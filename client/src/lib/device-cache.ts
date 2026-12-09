// Keeps the last answer of the list queries (Shows / Movies lists and Upcoming) on this device, so the lists
// appear immediately when the app opens and are refreshed from the server a moment later. Stored per user in
// localStorage and removed on logout; the server stays the source of truth.
import type { QueryClient, QueryKey } from '@tanstack/react-query';

const PREFIX = 'wt-lists:';
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

type Saved = Record<string, { at: number; data: unknown }>;

/** Only the user's lists: ['tracking', 'list', …] and ['tracking', 'upcoming']. */
export const isRemembered = (key: QueryKey) =>
  key[0] === 'tracking' && (key[1] === 'list' || key[1] === 'upcoming');

function read(userId: number): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFIX + userId) ?? '{}') as unknown;
    return saved && typeof saved === 'object' ? (saved as Saved) : {};
  } catch {
    return {};
  }
}

/** Puts the saved lists into the query cache, marked as outdated so they are refetched as soon as shown. */
export function restoreLists(qc: QueryClient, userId: number): void {
  forgetLists(userId); // only one account's lists on a device
  for (const [key, entry] of Object.entries(read(userId))) {
    if (!entry || Date.now() - entry.at > MAX_AGE_MS) continue;
    const queryKey = JSON.parse(key) as QueryKey;
    if (isRemembered(queryKey) && qc.getQueryData(queryKey) === undefined)
      qc.setQueryData(queryKey, entry.data, { updatedAt: 0 });
  }
}

/** Saves every list the server sends from now on. Returns the function that stops saving. */
export function saveLists(qc: QueryClient, userId: number): () => void {
  return qc.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'success') return;
    const { queryKey, state } = event.query;
    if (!isRemembered(queryKey) || state.dataUpdatedAt === 0) return; // 0 = a restored copy, nothing new
    const saved = read(userId);
    saved[JSON.stringify(queryKey)] = { at: state.dataUpdatedAt, data: state.data };
    try {
      localStorage.setItem(PREFIX + userId, JSON.stringify(saved));
    } catch {
      // Storage full or blocked (private mode): the app simply loads from the server as before.
    }
  });
}

/** Logout: no lists of any account stay on the device (`except`: keep this user's). */
export function forgetLists(except?: number): void {
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith(PREFIX) && key !== PREFIX + except) localStorage.removeItem(key);
  } catch {
    // Storage blocked: nothing was saved either.
  }
}
