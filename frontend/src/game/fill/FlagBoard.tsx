import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { FlagImage } from '../../flags/CountryFlag';

export interface FlagBoardProps {
  nameOf: (id: string) => string | undefined;
  /** The found country whose flag is pointed at or tapped: the map lifts it. */
  onPoint: (id: string | undefined) => void;
}

/** Between a flag and its name, px. */
const NAME_GAP_PX = 5;

/** The flag an event is on. */
const flagAt = (event: SyntheticEvent) =>
  (event.target as Element).closest('[data-flag]')?.getAttribute('data-flag') ?? undefined;

/**
 * Holds the flags of found countries (`FoundFlag`, each country once): pointing at one, or
 * tapping it, shows the country's name (issue #138).
 */
function FlagBoard({
  nameOf,
  onPoint,
  className,
  children,
}: FlagBoardProps & { className: string; children: ReactNode }) {
  const [pointed, setPointed] = useState<string | undefined>();
  const boardRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLSpanElement>(null);

  const point = (id: string | undefined) => {
    if (id === pointed) return;
    setPointed(id);
    onPoint(id);
  };

  // Over its flag, or under it at the top, within the board. On every draw: a new flag moves
  // the others along.
  useLayoutEffect(() => {
    const name = nameRef.current;
    const board = boardRef.current;
    if (!name || !board) return;
    const flag = board.querySelector(`[data-flag="${pointed}"]`);
    // Gone from view (its region was closed).
    name.hidden = !flag;
    if (!flag) return;
    flag.setAttribute('data-pointed', '');
    const box = board.getBoundingClientRect();
    const at = flag.getBoundingClientRect();
    const middle = at.left - box.left + (at.width - name.offsetWidth) / 2;
    const room = box.width - name.offsetWidth;
    const above = at.top - box.top - name.offsetHeight - NAME_GAP_PX;
    const top = above >= 0 ? above : at.bottom - box.top + NAME_GAP_PX;
    name.style.left = `${Math.max(0, Math.min(room, middle))}px`;
    name.style.top = `${top + board.scrollTop}px`;
    return () => flag.removeAttribute('data-pointed');
  });

  // A tapped flag keeps its name until something else is tapped.
  useEffect(() => {
    if (!pointed) return;
    const onDown = (event: PointerEvent) => {
      if (boardRef.current?.contains(event.target as Node)) return;
      setPointed(undefined);
      onPoint(undefined);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [pointed, onPoint]);

  return (
    <div
      ref={boardRef}
      className={`fill-flags ${className}`}
      onPointerOver={(event) => event.pointerType !== 'touch' && point(flagAt(event))}
      onPointerLeave={(event) => event.pointerType !== 'touch' && point(undefined)}
      onClick={(event) => point(flagAt(event))}
    >
      {children}
      {pointed && (
        // The flag's alt text says it to screen readers.
        <span ref={nameRef} className="fill-flag-name" aria-hidden="true">
          {nameOf(pointed)}
        </span>
      )}
    </div>
  );
}

/** A found country's flag, in a list on a `FlagBoard`. */
export function FoundFlag({ id, name }: { id: string; name: string | undefined }) {
  return (
    <li data-flag={id} className="fill-flag">
      <FlagImage id={id} alt={name} size="fill" />
    </li>
  );
}

export default FlagBoard;
