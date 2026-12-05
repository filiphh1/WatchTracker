// Shows and Movies tabs: Watch List, Watched and Upcoming sub-pages.
import { tmdbImage, type MediaType, type TrackStatus, type TrackedItem } from '@watchtracker/shared';
import { useState } from 'react';
import { Link, NavLink, useLocation, useParams } from 'react-router';
import type { SheetState } from '../App';
import { useAddTracking, useRemoveTracking, useSetStatus, useTrackedList } from '../api/tracking';
import { CheckCircle } from '../components/CheckCircle';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { FormMessage } from '../components/Field';
import { SwipeList, SwipeRow } from '../components/SwipeRow';
import { useToast } from '../components/Toast';
import { UpcomingList } from '../components/UpcomingList';

const LABELS: Record<MediaType, string> = { tv: 'Shows', movie: 'Movies' };

/** Tap the empty circle to mark watched (a show: every aired episode); tap the green one to undo. */
function StatusCircle({ item }: { item: TrackedItem }) {
  const setStatus = useSetStatus();
  const toast = useToast();
  const [confirmUndo, setConfirmUndo] = useState(false);
  const watched = item.status === 'watched';
  const change = (status: TrackStatus) =>
    setStatus.mutate({ id: item.id, status }, { onError: (e) => toast({ message: e.message }) });

  return (
    <>
      <CheckCircle
        done={watched}
        label={watched ? `Move ${item.title} back to the watch list` : `Mark ${item.title} as watched`}
        disabled={setStatus.isPending}
        onClick={() =>
          watched ? (item.mediaType === 'tv' ? setConfirmUndo(true) : change('watchlist')) : change('watched')
        }
      />
      {confirmUndo && (
        <ConfirmDialog
          title={`Move ${item.title} back to the watch list?`}
          message="This unticks all of its episodes."
          confirmLabel="Untick all episodes"
          danger
          onConfirm={() => {
            setConfirmUndo(false);
            change('watchlist');
          }}
          onCancel={() => setConfirmUndo(false)}
        />
      )}
    </>
  );
}

function ListRow({ item, onRemove }: { item: TrackedItem; onRemove: (item: TrackedItem) => void }) {
  const thumb = tmdbImage(item.posterPath, 'w185');
  const location = useLocation();
  const sub =
    item.mediaType === 'tv' && item.remaining != null && item.status === 'watchlist'
      ? `${item.remaining} episode${item.remaining === 1 ? '' : 's'} left`
      : null;
  return (
    <SwipeRow onDelete={() => onRemove(item)} deleteLabel={`Delete ${item.title}`}>
      <div className="list-row">
        {/* Opened from a list: as a sheet over the list (see App.tsx). */}
        <Link
          to={`/title/${item.mediaType}/${item.tmdbId}`}
          state={{ background: location } satisfies SheetState}
          className="list-row-link"
        >
          {thumb ? <img src={thumb} alt="" className="thumb" /> : <div className="thumb poster-fallback" />}
          <span className="list-row-text">
            <span className="list-row-title">{item.title}</span>
            {sub && <span className="muted small">{sub}</span>}
          </span>
        </Link>
        <StatusCircle item={item} />
      </div>
    </SwipeRow>
  );
}

function TrackedList({ mediaType, status }: { mediaType: MediaType; status: TrackStatus }) {
  const list = useTrackedList(mediaType, status);
  const remove = useRemoveTracking();
  const add = useAddTracking();
  const toast = useToast();
  const [confirming, setConfirming] = useState<TrackedItem | null>(null);

  const doRemove = (item: TrackedItem) =>
    remove.mutate(item.id, {
      onSuccess: () =>
        toast({
          message: `Removed ${item.title}`,
          // Movies can be put back exactly; a show's episode progress is gone, hence the confirmation instead.
          action:
            item.mediaType === 'movie'
              ? {
                  label: 'Undo',
                  run: () => add.mutate({ tmdbId: item.tmdbId, mediaType: 'movie', status: item.status }),
                }
              : undefined,
        }),
      onError: (e) => toast({ message: e.message }),
    });

  if (list.isPending)
    return (
      <p className="muted" aria-busy="true">
        Loading…
      </p>
    );
  if (list.isError) return <FormMessage kind="error">{list.error.message}</FormMessage>;
  if (list.data.length === 0)
    return (
      <p className="muted empty">
        {status === 'watchlist'
          ? `Nothing here yet. Search on Home and add ${mediaType === 'tv' ? 'shows' : 'movies'} to your watch list.`
          : `No watched ${mediaType === 'tv' ? 'shows' : 'movies'} yet.`}
      </p>
    );

  return (
    <>
      <SwipeList>
        {list.data.map((item) => (
          <ListRow
            key={item.id}
            item={item}
            onRemove={(i) => (i.mediaType === 'tv' ? setConfirming(i) : doRemove(i))}
          />
        ))}
      </SwipeList>
      {confirming && (
        <ConfirmDialog
          title={`Remove ${confirming.title}?`}
          message="This also deletes your episode progress for this show."
          confirmLabel="Remove"
          danger
          onConfirm={() => {
            doRemove(confirming);
            setConfirming(null);
          }}
          onCancel={() => setConfirming(null)}
        />
      )}
    </>
  );
}

export function ListPage({ mediaType }: { mediaType: MediaType }) {
  const { '*': sub = '' } = useParams();
  const base = mediaType === 'tv' ? '/shows' : '/movies';
  const tab = sub === 'watched' ? 'watched' : sub === 'upcoming' ? 'upcoming' : 'watchlist';

  return (
    <div className="page">
      <nav className="sub-tabs" aria-label={`${LABELS[mediaType]} lists`}>
        <NavLink to={base} end>
          Watch List
        </NavLink>
        <NavLink to={`${base}/watched`}>Watched</NavLink>
        <NavLink to={`${base}/upcoming`}>Upcoming</NavLink>
      </nav>
      {tab === 'upcoming' ? (
        <UpcomingList mediaType={mediaType} />
      ) : (
        <TrackedList key={tab} mediaType={mediaType} status={tab} />
      )}
    </div>
  );
}
