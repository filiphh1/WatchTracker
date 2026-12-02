import { tmdbImage, type MediaType, type TitleDetails } from '@watchtracker/shared';
import { useNavigate, useParams } from 'react-router';
import { useCollection, useTitle } from '../api/catalog';
import { useLookup } from '../api/tracking';
import { EpisodesSection } from '../components/EpisodesSection';
import { FormMessage } from '../components/Field';
import { PosterCard, PosterGrid } from '../components/PosterCard';
import { TrackingActions } from '../components/TrackingActions';
import { AddToUniverse, UniverseRows } from '../components/UniverseRows';
import { formatDate } from '../lib/dates';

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
  return <ShowFacts title={title} />;
}

function ShowFacts({ title }: { title: TitleDetails }) {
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
        <p>
          Next: S{title.nextEpisode.seasonNumber} E{title.nextEpisode.episodeNumber} ·{' '}
          {title.nextEpisode.name}
          {title.nextEpisode.airDate && ` — ${formatDate(title.nextEpisode.airDate)}`}
        </p>
      )}
    </section>
  );
}

/** Detail view of any movie or show: the same page whether opened from search, a list or a link. */
export function TitlePage() {
  const params = useParams();
  const navigate = useNavigate();
  const mediaType = params.mediaType as MediaType;
  const tmdbId = Number(params.tmdbId);
  const valid = (mediaType === 'movie' || mediaType === 'tv') && Number.isInteger(tmdbId) && tmdbId > 0;
  const { data: title, isPending, isError, error } = useTitle(mediaType, valid ? tmdbId : 0);
  const tracked = useLookup(mediaType, tmdbId, valid).data;

  const back = (
    <button className="back-button" onClick={() => navigate(-1)} aria-label="Back">
      ‹ Back
    </button>
  );

  if (!valid)
    return (
      <div className="page">
        {back}
        <FormMessage kind="error">This title does not exist.</FormMessage>
      </div>
    );
  if (isPending)
    return (
      <div className="page" aria-busy="true">
        {back}
        <p className="muted">Loading…</p>
      </div>
    );
  if (isError)
    return (
      <div className="page">
        {back}
        <FormMessage kind="error">{error.message}</FormMessage>
      </div>
    );

  // The user's own cover wins over the TMDB poster.
  const poster = tracked?.customCoverUrl ?? tmdbImage(title.posterPath, 'w500');
  const meta = [
    title.year,
    title.rating ? `★ ${title.rating}` : null,
    title.runtime ? `${title.runtime} min` : null,
    title.mediaType === 'tv' ? 'Show' : 'Movie',
  ].filter(Boolean);

  return (
    <article className="page title-page">
      {back}
      <div className="title-head">
        {poster ? (
          <img className="title-poster" src={poster} alt={`Poster of ${title.title}`} />
        ) : (
          <div className="title-poster poster-fallback">{title.title}</div>
        )}
        <div>
          <h1>{title.title}</h1>
          <p className="muted">{meta.join(' · ')}</p>
          {title.genres.length > 0 && <p className="muted small">{title.genres.join(', ')}</p>}
        </div>
      </div>

      <div className="title-actions">
        <TrackingActions title={title} />
        <AddToUniverse title={title} />
        {title.trailerKey ? (
          <a
            className="btn"
            href={`https://www.youtube.com/watch?v=${encodeURIComponent(title.trailerKey)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            ▶ Trailer
          </a>
        ) : (
          <button className="btn" disabled>
            No trailer found
          </button>
        )}
      </div>

      {title.overview && <p className="overview">{title.overview}</p>}

      <UniverseRows title={title} />
      {title.mediaType === 'movie' && <CollectionRow title={title} />}
      {title.mediaType === 'tv' && <ShowEpisodes title={title} />}
    </article>
  );
}
