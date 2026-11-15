// The detail page's main button: + Add to list → Mark as watched → ✓ Watched (tap to undo),
// plus "Remove from list" with an in-app confirmation.
import type { TitleDetails } from '@watchtracker/shared';
import { useState } from 'react';
import { useAddTracking, useLookup, useRemoveTracking, useSetMovieStatus } from '../api/tracking';
import { ConfirmDialog } from './ConfirmDialog';
import { useToast } from './Toast';

export function TrackingActions({ title }: { title: TitleDetails }) {
  const lookup = useLookup(title.mediaType, title.tmdbId);
  const add = useAddTracking();
  const setStatus = useSetMovieStatus();
  const remove = useRemoveTracking();
  const toast = useToast();
  const [confirmRemove, setConfirmRemove] = useState(false);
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
        + Add to list
      </button>
    );
  } else if (item.mediaType === 'tv') {
    main = (
      <p className="tracking-state">
        {item.status === 'watched' ? '✓ Watched — every aired episode is ticked' : 'On your watch list'}
      </p>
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
        disabled={busy}
        onClick={() => setStatus.mutate({ id: item.id, status: 'watchlist' }, { onError })}
      >
        ✓ Watched (tap to undo)
      </button>
    );
  }

  return (
    <>
      {main}
      {item && (
        <button className="link-danger" disabled={busy} onClick={() => setConfirmRemove(true)}>
          Remove from list
        </button>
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
