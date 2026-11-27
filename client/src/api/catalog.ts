// React Query hooks for catalogue data. Results are cached in the browser for a few minutes too.
import type {
  CollectionDetails,
  MediaType,
  RecommendationsResponse,
  SearchResponse,
  TitleDetails,
} from '@watchtracker/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { get } from './client';

export function useSearch(query: string) {
  const q = query.trim();
  return useQuery({
    queryKey: ['search', q],
    queryFn: () => get<SearchResponse>(`/api/catalog/search?q=${encodeURIComponent(q)}`),
    enabled: q.length > 0,
    placeholderData: keepPreviousData, // keep showing old results while the new ones load
    staleTime: 10 * 60 * 1000,
  });
}

export function useTitle(mediaType: MediaType, tmdbId: number) {
  return useQuery({
    queryKey: ['title', mediaType, tmdbId],
    queryFn: () => get<TitleDetails>(`/api/catalog/title/${mediaType}/${tmdbId}`),
    staleTime: 10 * 60 * 1000,
  });
}

export function useCollection(id: number | undefined) {
  return useQuery({
    queryKey: ['collection', id],
    queryFn: () => get<CollectionDetails>(`/api/catalog/collection/${id}`),
    enabled: id !== undefined,
    staleTime: 60 * 60 * 1000,
  });
}

/** Different on every server call, so it only changes when the user asks ("More recommendations"). */
export function useRecommendations(enabled: boolean) {
  return useQuery({
    queryKey: ['recommendations'],
    queryFn: () => get<RecommendationsResponse>('/api/recommendations'),
    enabled,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}
