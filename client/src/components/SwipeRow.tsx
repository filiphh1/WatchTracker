// iPhone-style swipe-left-to-delete. Only one row can be open at a time: opening a row closes the
// previous one through a shared "close the open row" callback.
// Keyboard users reach the Delete button with Tab; focusing it opens the row.
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';

const OPEN_WIDTH = 88;

type Closer = () => void;
const OpenRowContext = createContext<{ current: Closer | null }>({ current: null });

export function SwipeList({ children }: { children: ReactNode }) {
  const openRowRef = useRef<Closer | null>(null);
  return (
    <OpenRowContext.Provider value={openRowRef}>
      <ul className="list">{children}</ul>
    </OpenRowContext.Provider>
  );
}

interface Gesture {
  startX: number;
  startY: number;
  base: number;
  /** null until the first few pixels decide between a horizontal swipe and a vertical scroll */
  horizontal: boolean | null;
}

export function SwipeRow({
  children,
  onDelete,
  deleteLabel,
}: {
  children: ReactNode;
  onDelete: () => void;
  deleteLabel: string;
}) {
  const openRowRef = useContext(OpenRowContext);
  const [offset, setOffset] = useState(0);
  const gestureRef = useRef<Gesture | null>(null);

  const close: Closer = () => setOffset(0);
  const open = () => {
    if (openRowRef.current && openRowRef.current !== close) openRowRef.current();
    openRowRef.current = close;
    setOffset(-OPEN_WIDTH);
  };

  return (
    <li className="swipe-row">
      <button
        className="swipe-delete"
        aria-label={deleteLabel}
        onFocus={open}
        onBlur={close}
        onClick={() => {
          close();
          onDelete();
        }}
      >
        Delete
      </button>
      <div
        className="swipe-content"
        style={{ transform: `translateX(${offset}px)` }}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse') return; // swiping is for touch; mouse users use Tab/the button
          gestureRef.current = { startX: e.clientX, startY: e.clientY, base: offset, horizontal: null };
        }}
        onPointerMove={(e) => {
          const g = gestureRef.current;
          if (!g) return;
          const dx = e.clientX - g.startX;
          const dy = e.clientY - g.startY;
          if (g.horizontal === null && Math.abs(dx) + Math.abs(dy) > 8) {
            gestureRef.current = { ...g, horizontal: Math.abs(dx) > Math.abs(dy) };
          }
          if (gestureRef.current?.horizontal)
            setOffset(Math.max(-OPEN_WIDTH * 1.5, Math.min(0, g.base + dx)));
        }}
        onPointerUp={() => {
          const wasHorizontal = gestureRef.current?.horizontal;
          gestureRef.current = null;
          if (!wasHorizontal) return;
          if (offset < -OPEN_WIDTH / 2) open();
          else close();
        }}
        onPointerCancel={() => {
          gestureRef.current = null;
          close();
        }}
        onClickCapture={(e) => {
          // A tap on an open row only closes it (instead of opening the title).
          if (offset !== 0) {
            e.preventDefault();
            e.stopPropagation();
            close();
          }
        }}
      >
        {children}
      </div>
    </li>
  );
}
