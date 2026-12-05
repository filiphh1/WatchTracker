// Upcoming sub-page: next episode or release date, soonest first, with a countdown.
import { tmdbImage, type MediaType, type TrackedItem } from '@watchtracker/shared';
import { Link, useLocation } from 'react-router';
import type { SheetState } from '../App';
import { useUpcoming } from '../api/notifications';
import { formatDate } from '../lib/dates';
import { FormMessage } from './Field';

export function countdown(days: number): string {
  if (days <= 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${days} days`;
}

/** The countdown: a big number with a small "DAYS" under it ("Today" on the day itself). */
function DaysCount({ days }: { days: number }) {
  return (
    <span className="days-count" aria-label={countdown(days)}>
      {days <= 0 ? (
        <span className="days-number today" aria-hidden="true">
          Today
        </span>
      ) : (
        <>
          <span className="days-number" aria-hidden="true">
            {days}
          </span>
          <span className="days-label" aria-hidden="true">
            {days === 1 ? 'day' : 'days'}
          </span>
        </>
      )}
    </span>
  );
}

function Row({ item, line, date, days }: { item: TrackedItem; line: string; date: string; days: number }) {
  const thumb = tmdbImage(item.posterPath, 'w185');
  const location = useLocation();
  return (
    <li className="list-row upcoming-row">
      <Link
        to={`/title/${item.mediaType}/${item.tmdbId}`}
        state={{ background: location } satisfies SheetState}
        className="list-row-link"
      >
        {thumb ? <img src={thumb} alt="" className="thumb" /> : <div className="thumb poster-fallback" />}
        <span className="list-row-text">
          <span className="list-row-title">{item.title}</span>
          <span className="muted small">{line}</span>
          <span className="muted small">{formatDate(date)}</span>
        </span>
      </Link>
      <DaysCount days={days} />
    </li>
  );
}

export function UpcomingList({ mediaType }: { mediaType: MediaType }) {
  const upcoming = useUpcoming();
  if (upcoming.isPending)
    return (
      <p className="muted" aria-busy="true">
        Loading…
      </p>
    );
  if (upcoming.isError) return <FormMessage kind="error">{upcoming.error.message}</FormMessage>;

  if (mediaType === 'tv') {
    const shows = upcoming.data.shows;
    if (shows.length === 0) return <p className="muted empty">No announced episodes for your shows.</p>;
    return (
      <ul className="list">
        {shows.map((s) => (
          <Row
            key={s.item.id}
            item={s.item}
            line={`S${s.episode.seasonNumber} E${s.episode.episodeNumber} · ${s.episode.name}`}
            date={s.episode.airDate}
            days={s.daysUntil}
          />
        ))}
      </ul>
    );
  }
  const movies = upcoming.data.movies;
  if (movies.length === 0) return <p className="muted empty">No upcoming releases on your watch list.</p>;
  return (
    <ul className="list">
      {movies.map((m) => (
        <Row key={m.item.id} item={m.item} line="Release" date={m.releaseDate} days={m.daysUntil} />
      ))}
    </ul>
  );
}
