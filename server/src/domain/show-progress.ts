// The show-status rule, as pure functions (no database, no network) so it is easy to test.
//
//   * An episode has AIRED when it has an air date and that date is on or before TODAY.
//   * TODAY is the calendar date in the configured time zone (TZ), not in UTC.
//   * Specials (season 0) never count — they are not in the season list at all.
//   * A show is WATCHED  ⇔  at least one episode has aired  AND  every aired episode is ticked.
import type { EpisodeRef, Season, ShowProgress } from '@watchtracker/shared';

export interface EpisodeKey {
  season: number;
  episode: number;
}

/** Calendar date (YYYY-MM-DD) of `now` in time zone `tz`. */
export function todayIn(tz: string, now: Date): string {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function isAired(airDate: string | null, today: string): boolean {
  return airDate !== null && airDate <= today; // ISO dates compare correctly as strings
}

export const keyOf = (e: EpisodeKey) => `${e.season}x${e.episode}`;

export function airedEpisodes(seasons: Season[], today: string): EpisodeKey[] {
  return seasons
    .filter((s) => s.seasonNumber > 0)
    .flatMap((s) =>
      s.episodes
        .filter((e) => isAired(e.airDate, today))
        .map((e) => ({ season: s.seasonNumber, episode: e.episodeNumber })),
    );
}

export function computeProgress(seasons: Season[], ticked: EpisodeKey[], today: string): ShowProgress {
  const tickedSet = new Set(ticked.map(keyOf));
  const aired = airedEpisodes(seasons, today);
  const watchedCount = aired.filter((e) => tickedSet.has(keyOf(e))).length;

  let nextEpisode: EpisodeRef | null = null;
  for (const s of [...seasons]
    .filter((x) => x.seasonNumber > 0)
    .sort((a, b) => a.seasonNumber - b.seasonNumber)) {
    const upcoming = s.episodes.find((e) => e.airDate !== null && e.airDate > today);
    if (upcoming) {
      nextEpisode = {
        seasonNumber: s.seasonNumber,
        episodeNumber: upcoming.episodeNumber,
        name: upcoming.name,
        airDate: upcoming.airDate,
      };
      break;
    }
  }

  return {
    status: aired.length > 0 && watchedCount === aired.length ? 'watched' : 'watchlist',
    airedCount: aired.length,
    watchedCount,
    remaining: aired.length - watchedCount,
    nextEpisode,
  };
}
