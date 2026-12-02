// Detail page: "More in <universe>" rows and a picker to add this title to a universe.
import type { TitleDetails } from '@watchtracker/shared';
import { useAddToUniverse, useUniverses, useUniversesForTitle } from '../api/universes';
import { PosterCard, PosterGrid } from './PosterCard';
import { useToast } from './Toast';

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

export function AddToUniverse({ title }: { title: TitleDetails }) {
  const all = useUniverses();
  const containing = useUniversesForTitle(title.mediaType, title.tmdbId);
  const add = useAddToUniverse();
  const toast = useToast();
  const inside = new Set(containing.data?.map((u) => u.id));
  const options = all.data?.filter((u) => !inside.has(u.id)) ?? [];
  if (options.length === 0) return null;

  return (
    <label className="add-to-universe">
      <span className="visually-hidden">Add to a universe</span>
      <select
        value=""
        disabled={add.isPending}
        onChange={(e) => {
          const id = Number(e.target.value);
          if (!id) return;
          add.mutate(
            { id, tmdbId: title.tmdbId, mediaType: title.mediaType },
            {
              onSuccess: (u) => toast({ message: `Added to ${u.name}` }),
              onError: (err) => toast({ message: err.message }),
            },
          );
        }}
      >
        <option value="">＋ Add to a universe…</option>
        {options.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name}
          </option>
        ))}
      </select>
    </label>
  );
}
