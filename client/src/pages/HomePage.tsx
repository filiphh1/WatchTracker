import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useSearch } from '../api/catalog';
import { FormMessage } from '../components/Field';
import { PosterCard, PosterGrid } from '../components/PosterCard';
import { useDebounce } from '../lib/useDebounce';

/** Home: search the worldwide catalogue. Recommendations appear here when not searching. */
export function HomePage() {
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(params.get('q') ?? '');
  const query = useDebounce(text, 400);
  const search = useSearch(query);

  // Keep the query in the URL so "back" from a title returns to the same results.
  useEffect(() => {
    if ((params.get('q') ?? '') !== query) setParams(query ? { q: query } : {}, { replace: true });
  }, [query, params, setParams]);

  const searching = query.trim().length > 0;

  return (
    <div className="page">
      <h1>Home</h1>
      <div className="search-box">
        <label htmlFor="search" className="visually-hidden">
          Search movies and shows
        </label>
        <input
          id="search"
          type="search"
          placeholder="Search movies and shows…"
          autoComplete="off"
          enterKeyHint="search"
          maxLength={100}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>

      {searching && search.isError && <FormMessage kind="error">{search.error.message}</FormMessage>}
      {searching && search.isPending && (
        <p className="muted" aria-busy="true">
          Searching…
        </p>
      )}
      {searching && search.data && search.data.results.length === 0 && (
        <p className="muted">Nothing found for “{query}”.</p>
      )}
      {searching && search.data && search.data.results.length > 0 && (
        <section aria-label="Search results">
          <PosterGrid>
            {search.data.results.map((r) => (
              <PosterCard
                key={`${r.mediaType}-${r.tmdbId}`}
                {...r}
                subtitle={[r.mediaType === 'tv' ? 'Show' : 'Movie', r.year].filter(Boolean).join(' · ')}
              />
            ))}
          </PosterGrid>
        </section>
      )}

      {!searching && (
        <p className="muted">
          Search for a movie or show to add it to your lists. Recommendations will appear here.
        </p>
      )}
    </div>
  );
}
