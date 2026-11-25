// Upcoming sub-page: next episode or release date, soonest first, with a countdown.
import { tmdbImage, type MediaType, type TrackedItem } from '@watchtracker/shared';
import { Link } from 'react-router';
import { useUpcoming } from '../api/notifications';
import { formatDate } from '../lib/dates';
import { FormMessage } from './Field';

export function countdown(days: number): string {
  if (days <= 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${days} days`;
}

function Row({ item, line, date, days }: { item: TrackedItem; line: string; date: string; days: number }) {
  const thumb = item.customCoverUrl ?? tmdbImage(item.posterPath, 'w92');
  return (
    <li className="list-row upcoming-row">
      <Link to={`/title/${item.mediaType}/${item.tmdbId}`} className="list-row-link">
        {thumb ? <img src={thumb} alt="" className="thumb" /> : <div className="thumb poster-fallback" />}
        <span className="list-row-text">
          <span className="list-row-title">{item.title}</span>
          <span className="muted small">{line}</span>
          <span className="muted small">{formatDate(date)}</span>
        </span>
      </Link>
      <span className={`countdown ${days <= 1 ? 'soon' : ''}`}>{countdown(days)}</span>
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
