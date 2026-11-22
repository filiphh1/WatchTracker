// React Query hooks for the user's lists. After every change all tracking queries are
// refetched, so every list and the detail page show the server's state.
import type { MediaType, TrackStatus, TrackedItem } from '@watchtracker/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { del, get, patch, post } from './client';

export const trackingKey = ['tracking'] as const;

export function useTrackedList(mediaType: MediaType, status: TrackStatus) {
  return useQuery({
    queryKey: [...trackingKey, 'list', mediaType, status],
    queryFn: () => get<TrackedItem[]>(`/api/tracking?mediaType=${mediaType}&status=${status}`),
  });
}

export function useLookup(mediaType: MediaType, tmdbId: number, enabled = true) {
  return useQuery({
    queryKey: [...trackingKey, 'lookup', mediaType, tmdbId],
    queryFn: async () =>
      (await get<{ item: TrackedItem | null }>(`/api/tracking/lookup/${mediaType}/${tmdbId}`)).item,
    enabled,
  });
}

function useInvalidateTracking() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: trackingKey });
}

export function useAddTracking() {
  const invalidate = useInvalidateTracking();
  return useMutation({
    mutationFn: (input: { tmdbId: number; mediaType: MediaType; status?: TrackStatus }) =>
      post<TrackedItem>('/api/tracking', input),
    onSettled: invalidate,
  });
}

export function useSetStatus() {
  const invalidate = useInvalidateTracking();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: TrackStatus }) =>
      patch<TrackedItem>(`/api/tracking/${id}`, { status }),
    onSettled: invalidate,
  });
}

export function useRemoveTracking() {
  const invalidate = useInvalidateTracking();
  return useMutation({
    mutationFn: (id: number) => del(`/api/tracking/${id}`),
    onSettled: invalidate,
  });
}
