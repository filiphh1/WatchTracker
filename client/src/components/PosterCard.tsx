import { tmdbImage, type MediaType } from '@watchtracker/shared';
import { Link } from 'react-router';

interface Props {
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  subtitle?: string;
}

/** A poster tile that opens the title's detail page. Titles without a poster get a text tile. */
export function PosterCard({ tmdbId, mediaType, title, posterPath, subtitle }: Props) {
  const src = tmdbImage(posterPath, 'w342');
  return (
    <Link to={`/title/${mediaType}/${tmdbId}`} className="poster-card">
      {src ? (
        <img src={src} alt={title} loading="lazy" />
      ) : (
        <div className="poster-fallback" aria-hidden="true">
          {title}
        </div>
      )}
      <span className="poster-title">{title}</span>
      {subtitle && <span className="poster-sub">{subtitle}</span>}
    </Link>
  );
}

/** `cards` laid out as a responsive grid, or as one horizontally scrolling row. */
export function PosterGrid({ children, row = false }: { children: React.ReactNode; row?: boolean }) {
  return <div className={row ? 'poster-row' : 'poster-grid'}>{children}</div>;
}
