// Detail page: "More in <universe>" rows. Titles are added to universes in Profile → Universes.
import type { TitleDetails } from '@watchtracker/shared';
import { useUniversesForTitle } from '../api/universes';
import { PosterCard, PosterGrid } from './PosterCard';

export function UniverseRows({ title }: { title: TitleDetails }) {
  const containing = useUniversesForTitle(title.mediaType, title.tmdbId);
  return (
    <>
      {containing.data
        ?.filter((u) => u.items.length > 0)
        .map((u) => (
          <section key={u.id} className="detail-section">
            <h2>More in {u.name}</h2>
            <PosterGrid row>
              {u.items.map((i) => (
                <PosterCard
                  key={i.id}
                  tmdbId={i.tmdbId}
                  mediaType={i.mediaType}
                  title={i.title}
                  posterPath={i.posterPath}
                  subtitle={i.mediaType === 'tv' ? 'Show' : 'Movie'}
                />
              ))}
            </PosterGrid>
          </section>
        ))}
    </>
  );
}
