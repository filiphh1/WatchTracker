// Home, when not searching: "Movies you might like" / "Shows you might like" + a refresh button.
import type { TitleSummary } from '@watchtracker/shared';
import { useRecommendations } from '../api/catalog';
import { FormMessage } from './Field';
import { PosterCard, PosterGrid } from './PosterCard';

function Row({ title, items }: { title: string; items: TitleSummary[] }) {
  if (items.length === 0) return null;
  return (
    <section className="detail-section" aria-label={title}>
      <h2>{title}</h2>
      <PosterGrid row>
        {items.map((r) => (
          <PosterCard
            key={`${r.mediaType}-${r.tmdbId}`}
            {...r}
            subtitle={r.year ? String(r.year) : undefined}
          />
        ))}
      </PosterGrid>
    </section>
  );
}

export function Recommendations() {
  const recs = useRecommendations(true);
  if (recs.isPending)
    return (
      <p className="muted" aria-busy="true">
        Finding recommendations…
      </p>
    );
  if (recs.isError) return <FormMessage kind="error">{recs.error.message}</FormMessage>;
  const { movies, shows, basis } = recs.data;

  return (
    <>
      {basis === 'trending' && (
        <p className="muted small">Popular this week — add a few titles and these become personal.</p>
      )}
      <Row title="Movies you might like" items={movies} />
      <Row title="Shows you might like" items={shows} />
      {movies.length + shows.length === 0 ? (
        <p className="muted">No recommendations yet. Track a few more titles.</p>
      ) : (
        <button className="btn refresh-recs" disabled={recs.isFetching} onClick={() => void recs.refetch()}>
          {recs.isFetching ? 'Loading…' : '🔄 More recommendations'}
        </button>
      )}
    </>
  );
}
