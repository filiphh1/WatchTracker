// React Query hooks for a show's episodes. Ticks are applied to the screen immediately
// ("optimistic update") and rolled back if the server refuses; the server's answer then replaces them.
import type { EpisodesResponse } from '@watchtracker/shared';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { get, put } from './client';
import { trackingKey } from './tracking';

export const episodesKey = (itemId: number) => [...trackingKey, 'episodes', itemId] as const;

export function useEpisodes(itemId: number) {
  return useQuery({
    queryKey: episodesKey(itemId),
    queryFn: () => get<EpisodesResponse>(`/api/tracking/${itemId}/episodes`),
  });
}

/** Lists and the detail button depend on progress too: refresh them, but not the episode list just received. */
function refreshOthers(qc: QueryClient) {
  return qc.invalidateQueries({ queryKey: trackingKey, predicate: (q) => q.queryKey[1] !== 'episodes' });
}

type Tick = { season: number; episode?: number; watched: boolean };

/** Applies a tick to cached data so the circle changes at once. */
function applyTick(data: EpisodesResponse, t: Tick): EpisodesResponse {
  return {
    ...data,
    seasons: data.seasons.map((s) =>
      s.seasonNumber !== t.season
        ? s
        : {
            ...s,
            episodes: s.episodes.map((e) =>
              (t.episode === undefined || e.episodeNumber === t.episode) && (e.aired || !t.watched)
                ? { ...e, watched: t.watched }
                : e,
            ),
          },
    ),
  };
}

export function useTick(itemId: number) {
  const qc = useQueryClient();
  const key = episodesKey(itemId);
  return useMutation({
    mutationFn: (t: Tick) =>
      put<EpisodesResponse>(
        t.episode === undefined
          ? `/api/tracking/${itemId}/seasons/${t.season}`
          : `/api/tracking/${itemId}/seasons/${t.season}/episodes/${t.episode}`,
        { watched: t.watched },
      ),
    onMutate: async (t) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<EpisodesResponse>(key);
      if (previous) qc.setQueryData(key, applyTick(previous, t));
      return { previous };
    },
    onError: (_err, _t, context) => {
      if (context?.previous) qc.setQueryData(key, context.previous);
    },
    onSuccess: (data) => {
      qc.setQueryData(key, data);
    },
    onSettled: () => refreshOthers(qc),
  });
}
