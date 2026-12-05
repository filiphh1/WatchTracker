// Detail view as a bottom sheet over the Shows / Movies lists: it opens at 85 % of the
// screen and grows to full screen as soon as its content is scrolled. Swipe the handle down, tap outside,
// press Escape or tap ✕ to close — the list behind stays exactly where it was.
import { X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams } from 'react-router';
import { FormMessage } from './Field';
import { isValidTitleParams, TitleView } from './TitleView';

const CLOSE_DISTANCE = 110; // px dragged down before the sheet closes
const ANIMATION_MS = 260;

export function TitleSheet() {
  const params = useParams();
  const navigate = useNavigate();
  const tmdbId = Number(params.tmdbId);
  const [expanded, setExpanded] = useState(false);
  const [closing, setClosing] = useState(false);
  const [drag, setDrag] = useState(0);
  const dragStartRef = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => {
    setClosing(true);
    setTimeout(() => navigate(-1), ANIMATION_MS);
  }, [navigate]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    // The page behind must not scroll while the sheet is open.
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [close]);

  // A new title in the same sheet (e.g. from a "More in …" row) starts at the top again.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [params.mediaType, tmdbId]);

  const onPointerDown = (e: React.PointerEvent) => {
    if ((scrollRef.current?.scrollTop ?? 0) > 0) return; // only from the top: otherwise it is a scroll
    dragStartRef.current = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (dragStartRef.current === null) return;
    setDrag(Math.max(0, e.clientY - dragStartRef.current));
  };
  const onPointerUp = () => {
    if (dragStartRef.current === null) return;
    dragStartRef.current = null;
    if (drag > CLOSE_DISTANCE) close();
    else setDrag(0);
  };

  const label = 'Title details';
  return createPortal(
    <div className={`sheet-backdrop ${closing ? 'closing' : ''}`} onClick={close}>
      <div
        className={`sheet glass ${expanded ? 'expanded' : ''} ${closing ? 'closing' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="sheet-grabber"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <span className="grabber" aria-hidden="true" />
        </div>
        <button ref={closeRef} className="glass-button sheet-close" onClick={close} aria-label="Close">
          <X size={18} aria-hidden="true" />
        </button>
        <div
          ref={scrollRef}
          className="sheet-scroll"
          // Once it has grown to full screen it stays there (like iOS sheets).
          onScroll={(e) => {
            if (e.currentTarget.scrollTop > 4) setExpanded(true);
          }}
        >
          {isValidTitleParams(params.mediaType, tmdbId) ? (
            <TitleView mediaType={params.mediaType} tmdbId={tmdbId} />
          ) : (
            <FormMessage kind="error">This title does not exist.</FormMessage>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
