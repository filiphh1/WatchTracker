// Home, when not searching: the refresh button on top, then
// "Movies you might like" and "Shows you might like" as poster grids.
import type { TitleSummary } from '@watchtracker/shared';
import { RefreshCw } from 'lucide-react';
import { useRecommendations } from '../api/catalog';
import { FormMessage } from './Field';
import { PosterCard, PosterGrid } from './PosterCard';

function Block({ title, items }: { title: string; items: TitleSummary[] }) {
  if (items.length === 0) return null;
  return (
    <section className="rec-block" aria-label={title}>
      <h2>{title}</h2>
      <PosterGrid>
        {items.map((r) => (
          <PosterCard key={`${r.mediaType}-${r.tmdbId}`} {...r} />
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

  if (movies.length + shows.length === 0)
    return <p className="muted">Add a few titles to your lists, and recommendations will show up here.</p>;

  return (
    <>
      <button
        className="btn btn-secondary refresh-recs"
        disabled={recs.isFetching}
        onClick={() => void recs.refetch()}
      >
        <RefreshCw size={16} className={recs.isFetching ? 'spin' : ''} aria-hidden="true" />
        More recommendations
      </button>
      {basis === 'trending' && (
        <p className="muted small">Popular this week — they become personal as you add titles.</p>
      )}
      <Block title="Movies you might like" items={movies} />
      <Block title="Shows you might like" items={shows} />
    </>
  );
}
