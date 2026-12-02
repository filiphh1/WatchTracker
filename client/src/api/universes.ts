// Universe hooks. Every change refreshes all universe queries (lists and the "More in …" rows).
import type { MediaType, Universe } from '@watchtracker/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { del, get, post, uploadImage } from './client';

export const universesKey = ['universes'] as const;

export function useUniverses() {
  return useQuery({ queryKey: universesKey, queryFn: () => get<Universe[]>('/api/universes') });
}

export function useUniversesForTitle(mediaType: MediaType, tmdbId: number) {
  return useQuery({
    queryKey: [...universesKey, 'for', mediaType, tmdbId],
    queryFn: () => get<Universe[]>(`/api/universes/for-title/${mediaType}/${tmdbId}`),
  });
}

function useUniverseMutation<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSettled: () => qc.invalidateQueries({ queryKey: universesKey }) });
}

export const useCreateUniverse = () =>
  useUniverseMutation((name: string) => post<Universe>('/api/universes', { name }));

export const useDeleteUniverse = () => useUniverseMutation((id: number) => del(`/api/universes/${id}`));

export const useAddToUniverse = () =>
  useUniverseMutation(({ id, tmdbId, mediaType }: { id: number; tmdbId: number; mediaType: MediaType }) =>
    post<Universe>(`/api/universes/${id}/items`, { tmdbId, mediaType }),
  );

export const useRemoveFromUniverse = () =>
  useUniverseMutation(({ id, itemId }: { id: number; itemId: number }) =>
    del<Universe>(`/api/universes/${id}/items/${itemId}`),
  );

export const useUniverseCover = () =>
  useUniverseMutation(({ id, file }: { id: number; file: File | null }) =>
    file
      ? uploadImage<Universe>(`/api/universes/${id}/cover`, file)
      : del<Universe>(`/api/universes/${id}/cover`),
  );
