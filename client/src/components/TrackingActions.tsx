// The detail view's actions:
//   [ ▶ Trailer ] [ + Add to list → Mark as watched → ✓ Watched (tap to undo) ]
//   Remove from list
import type { TitleDetails } from '@watchtracker/shared';
import { Check, Play, Plus } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useAddTracking, useLookup, useRemoveTracking, useSetStatus } from '../api/tracking';
import { ConfirmDialog } from './ConfirmDialog';
import { useToast } from './Toast';

function TrailerButton({ trailerKey }: { trailerKey: string | null }) {
  if (!trailerKey)
    return (
      <button className="btn btn-secondary" disabled>
        No trailer
      </button>
    );
  return (
    <a
      className="btn btn-secondary"
      href={`https://www.youtube.com/watch?v=${encodeURIComponent(trailerKey)}`}
      target="_blank"
      rel="noopener noreferrer"
    >
      <Play size={16} fill="currentColor" aria-hidden="true" /> Trailer
    </a>
  );
}

export function TrackingActions({ title }: { title: TitleDetails }) {
  const lookup = useLookup(title.mediaType, title.tmdbId);
  const add = useAddTracking();
  const setStatus = useSetStatus();
  const remove = useRemoveTracking();
  const toast = useToast();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [confirmUnwatch, setConfirmUnwatch] = useState(false);
  // Opened from a sequel notification (?add=1): offer to put the movie on the Watch List.
  const [params, setParams] = useSearchParams();
  const offerAdd = params.get('add') === '1' && lookup.isSuccess && !lookup.data;
  const closeOffer = () =>
    setParams(
      (p) => {
        p.delete('add');
        return p;
      },
      { replace: true },
    );
  const item = lookup.data;
  const busy = lookup.isPending || add.isPending || setStatus.isPending || remove.isPending;
  const onError = (e: Error) => toast({ message: e.message });

  let main;
  if (!item) {
    main = (
      <button
        className="btn btn-primary"
        disabled={busy}
        onClick={() => add.mutate({ tmdbId: title.tmdbId, mediaType: title.mediaType }, { onError })}
      >
        <Plus size={18} aria-hidden="true" /> Add to list
      </button>
    );
  } else if (item.status === 'watchlist') {
    main = (
      <button
        className="btn btn-primary"
        disabled={busy}
        onClick={() => setStatus.mutate({ id: item.id, status: 'watched' }, { onError })}
      >
        Mark as watched
      </button>
    );
  } else {
    main = (
      <button
        className="btn btn-success"
        aria-label="Watched (tap to undo)"
        disabled={busy}
        onClick={() =>
          // For a show, undo clears the episode ticks, so ask first.
          item.mediaType === 'tv'
            ? setConfirmUnwatch(true)
            : setStatus.mutate({ id: item.id, status: 'watchlist' }, { onError })
        }
      >
        <Check size={18} aria-hidden="true" /> Watched
      </button>
    );
  }

  return (
    <>
      <div className="action-row">
        <TrailerButton trailerKey={title.trailerKey} />
        {main}
      </div>
      {item && (
        <button className="btn-remove" disabled={busy} onClick={() => setConfirmRemove(true)}>
          Remove from list
        </button>
      )}
      {offerAdd && (
        <ConfirmDialog
          title={`Add ${title.title} to your Watch List?`}
          message="You will get a notification when it comes out."
          confirmLabel="Add"
          cancelLabel="Not now"
          onConfirm={() => {
            closeOffer();
            add.mutate({ tmdbId: title.tmdbId, mediaType: title.mediaType }, { onError });
          }}
          onCancel={closeOffer}
        />
      )}
      {confirmUnwatch && item && (
        <ConfirmDialog
          title={`Move ${title.title} back to the watch list?`}
          message="This unticks all of its episodes."
          confirmLabel="Untick all episodes"
          danger
          onConfirm={() => {
            setConfirmUnwatch(false);
            setStatus.mutate({ id: item.id, status: 'watchlist' }, { onError });
          }}
          onCancel={() => setConfirmUnwatch(false)}
        />
      )}
      {confirmRemove && item && (
        <ConfirmDialog
          title={`Remove ${title.title}?`}
          message={
            item.mediaType === 'tv'
              ? 'It disappears from your lists and your episode progress is deleted.'
              : 'It disappears from your lists.'
          }
          confirmLabel="Remove"
          danger
          onConfirm={() => {
            setConfirmRemove(false);
            remove.mutate(item.id, { onError });
          }}
          onCancel={() => setConfirmRemove(false)}
        />
      )}
    </>
  );
}
