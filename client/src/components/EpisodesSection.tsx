// Every season and episode of a tracked show, each with its own circle
// Ticks update in place, so the page keeps its scroll position.
import type { SeasonState } from '@watchtracker/shared';
import { useState } from 'react';
import { useEpisodes, useTick } from '../api/episodes';
import { formatDate } from '../lib/dates';
import { FormMessage } from './Field';
import { useToast } from './Toast';

function SeasonBlock({ itemId, season, open }: { itemId: number; season: SeasonState; open: boolean }) {
  // `open` only sets the starting state; afterwards the user decides (no jumping while ticking).
  const [isOpen, setIsOpen] = useState(open);
  const tick = useTick(itemId);
  const toast = useToast();
  const onError = (e: Error) => toast({ message: e.message });
  const watchedAired = season.episodes.filter((e) => e.aired && e.watched).length;
  const complete = season.airedCount > 0 && watchedAired === season.airedCount;

  return (
    <details className="season" open={isOpen} onToggle={(e) => setIsOpen(e.currentTarget.open)}>
      <summary>
        <span className="season-name">{season.name}</span>
        <span className="muted small">
          {watchedAired}/{season.airedCount}
          {season.episodes.length > season.airedCount
            ? ` · ${season.episodes.length - season.airedCount} upcoming`
            : ''}
        </span>
      </summary>
      <button
        className="btn season-toggle"
        disabled={season.airedCount === 0}
        onClick={() => tick.mutate({ season: season.seasonNumber, watched: !complete }, { onError })}
      >
        {complete ? 'Untick the whole season' : 'Tick every aired episode of this season'}
      </button>
      <ul className="episodes">
        {season.episodes.map((e) => (
          <li key={e.episodeNumber} className={`episode ${e.aired ? '' : 'unaired'}`}>
            <span className="episode-text">
              <span>
                E{e.episodeNumber} · {e.name}
              </span>
              {!e.aired && (
                <span className="muted small">
                  {e.airDate ? `Airs ${formatDate(e.airDate)}` : 'Date not announced'}
                </span>
              )}
            </span>
            <button
              className={`status-circle small-circle ${e.watched ? 'done' : ''}`}
              aria-label={`S${season.seasonNumber} E${e.episodeNumber} ${e.name}: ${e.watched ? 'watched' : 'not watched'}`}
              aria-pressed={e.watched}
              disabled={!e.aired && !e.watched}
              onClick={() =>
                tick.mutate(
                  { season: season.seasonNumber, episode: e.episodeNumber, watched: !e.watched },
                  { onError },
                )
              }
            >
              {e.watched ? '✓' : ''}
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function EpisodesSection({ itemId }: { itemId: number }) {
  const episodes = useEpisodes(itemId);

  if (episodes.isPending)
    return (
      <p className="muted" aria-busy="true">
        Loading episodes…
      </p>
    );
  if (episodes.isError) return <FormMessage kind="error">{episodes.error.message}</FormMessage>;

  const { progress, seasons } = episodes.data;
  // Open the first season that still has unwatched aired episodes.
  const firstOpen = seasons.find((s) => s.episodes.some((e) => e.aired && !e.watched))?.seasonNumber;

  return (
    <section className="detail-section" aria-label="Episodes">
      <h2>Episodes</h2>
      <p className="muted">
        {progress.watchedCount} of {progress.airedCount} aired episodes watched
        {progress.remaining > 0
          ? ` · ${progress.remaining} left`
          : progress.airedCount > 0
            ? ' · all caught up'
            : ''}
      </p>
      {progress.nextEpisode?.airDate && (
        <p className="small">
          Next: S{progress.nextEpisode.seasonNumber} E{progress.nextEpisode.episodeNumber} on{' '}
          {formatDate(progress.nextEpisode.airDate)}
        </p>
      )}
      {seasons.map((s) => (
        <SeasonBlock key={s.seasonNumber} itemId={itemId} season={s} open={s.seasonNumber === firstOpen} />
      ))}
    </section>
  );
}
