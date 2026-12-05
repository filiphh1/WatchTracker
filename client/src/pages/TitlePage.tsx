// Full-screen detail page (opened from search, recommendations and links). Same content as the sheet.
import { ChevronLeft } from 'lucide-react';
import { useNavigate, useParams } from 'react-router';
import { FormMessage } from '../components/Field';
import { isValidTitleParams, TitleView } from '../components/TitleView';

export function TitlePage() {
  const params = useParams();
  const navigate = useNavigate();
  const tmdbId = Number(params.tmdbId);

  return (
    <div className="page title-page">
      <button className="glass-button back-button" onClick={() => navigate(-1)} aria-label="Back">
        <ChevronLeft size={22} aria-hidden="true" />
      </button>
      {isValidTitleParams(params.mediaType, tmdbId) ? (
        <TitleView mediaType={params.mediaType} tmdbId={tmdbId} />
      ) : (
        <FormMessage kind="error">This title does not exist.</FormMessage>
      )}
    </div>
  );
}
