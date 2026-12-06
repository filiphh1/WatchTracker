// The content of a title's detail view, shared by the full-screen page (from search) and the
// bottom sheet (from the Shows / Movies lists). Layout: centred poster, title,
// meta, [Trailer][main button], Remove from list, overview, then universes / collection / episodes.
// Adding a title to a universe is done only from Profile → Universes.
import { tmdbImage, type MediaType, type TitleDetails } from '@watchtracker/shared';
import { Star } from 'lucide-react';
import { useCollection, useTitle } from '../api/catalog';
import { useLookup } from '../api/tracking';
import { formatDate } from '../lib/dates';
import { EpisodesSection } from './EpisodesSection';
import { FormMessage } from './Field';
import { PosterCard, PosterGrid } from './PosterCard';
import { TrackingActions } from './TrackingActions';
import { UniverseRows } from './UniverseRows';

function CollectionRow({ title }: { title: TitleDetails }) {
  const collection = useCollection(title.collection?.id);
  const others = collection.data?.parts.filter((p) => p.tmdbId !== title.tmdbId) ?? [];
  if (!title.collection || others.length === 0) return null;
  return (
    <section className="detail-section">
      <h2>More in {collection.data?.name ?? title.collection.name}</h2>
      <PosterGrid row>
        {others.map((p) => (
          <PosterCard
            key={p.tmdbId}
            tmdbId={p.tmdbId}
            mediaType="movie"
            title={p.title}
            posterPath={p.posterPath}
            subtitle={p.releaseDate?.slice(0, 4)}
          />
        ))}
      </PosterGrid>
    </section>
  );
}

/** Tracked show: the full episode list. Not tracked: a short summary and a hint. */
function ShowEpisodes({ title }: { title: TitleDetails }) {
  const lookup = useLookup('tv', title.tmdbId);
  if (lookup.data) return <EpisodesSection itemId={lookup.data.id} />;
  const episodes = title.seasons.reduce((n, s) => n + s.episodeCount, 0);
  return (
    <section className="detail-section">
      <h2>Episodes</h2>
      <p className="muted small">Add the show to your list to tick episodes.</p>
      <p className="muted">
        {title.seasons.length} season{title.seasons.length === 1 ? '' : 's'} · {episodes} episodes
        {title.status ? ` · ${title.status}` : ''}
      </p>
      {title.nextEpisode && (
        <p className="small">
          Next: S{title.nextEpisode.seasonNumber} E{title.nextEpisode.episodeNumber} ·{' '}
          {title.nextEpisode.name}
          {title.nextEpisode.airDate && ` — ${formatDate(title.nextEpisode.airDate)}`}
        </p>
      )}
    </section>
  );
}

export function isValidTitleParams(mediaType: string | undefined, tmdbId: number): mediaType is MediaType {
  return (mediaType === 'movie' || mediaType === 'tv') && Number.isInteger(tmdbId) && tmdbId > 0;
}

export function TitleView({ mediaType, tmdbId }: { mediaType: MediaType; tmdbId: number }) {
  const { data: title, isPending, isError, error } = useTitle(mediaType, tmdbId);

  if (isPending)
    return (
      <p className="muted center" aria-busy="true">
        Loading…
      </p>
    );
  if (isError) return <FormMessage kind="error">{error.message}</FormMessage>;

  const poster = tmdbImage(title.posterPath, 'w500');
  const meta = [
    title.year,
    title.runtime ? `${title.runtime} min` : null,
    title.mediaType === 'tv' ? 'Show' : 'Movie',
  ];

  return (
    <article className="title-view">
      {poster ? (
        <img className="title-poster" src={poster} alt={`Poster of ${title.title}`} />
      ) : (
        <div className="title-poster poster-fallback">{title.title}</div>
      )}
      <h1 className="title-name">{title.title}</h1>
      <p className="title-meta">
        {meta.filter(Boolean).join(' · ')}
        {title.rating && (
          <span className="rating">
            {' · '}
            <Star size={13} fill="currentColor" aria-hidden="true" /> {title.rating}
          </span>
        )}
      </p>
      {title.genres.length > 0 && <p className="title-genres">{title.genres.join(', ')}</p>}
      <TrackingActions title={title} />
      {title.overview && <p className="overview">{title.overview}</p>}

      <UniverseRows title={title} />
      {title.mediaType === 'movie' && <CollectionRow title={title} />}
      {title.mediaType === 'tv' && <ShowEpisodes title={title} />}
    </article>
  );
}
