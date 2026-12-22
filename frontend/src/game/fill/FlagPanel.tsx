import { useEffect, useId, useLayoutEffect, useRef, useState, type SyntheticEvent } from 'react';
import { FlagImage } from '../../flags/CountryFlag';

interface FlagPanelProps {
  /** The countries found, in the order they were. */
  found: readonly string[];
  total: number;
  nameOf: (id: string) => string | undefined;
  /** The found country whose flag is pointed at or tapped: the map lifts it. */
  onPoint: (id: string | undefined) => void;
}

/** From a flag up to its name, px. */
const NAME_GAP_PX = 5;

/** The flag an event is on. */
const flagAt = (event: SyntheticEvent) =>
  (event.target as Element).closest('[data-flag]')?.getAttribute('data-flag') ?? undefined;

/**
 * A region game's countries (issue #138): the flags of those found, the newest first, and a
 * piece of unknown land for each one still hidden, which says nothing about which it is.
 * Pointing at a flag, or tapping it, shows the country's name.
 */
function FlagPanel({ found, total, nameOf, onPoint }: FlagPanelProps) {
  const hatchId = `unknown${useId().replace(/[^\w-]/g, '')}`;
  const [pointed, setPointed] = useState<string | undefined>();
  const flagsRef = useRef<HTMLUListElement>(null);
  const nameRef = useRef<HTMLSpanElement>(null);

  const point = (id: string | undefined) => {
    if (id === pointed) return;
    setPointed(id);
    onPoint(id);
  };

  // Over its flag, within the panel; again when a new flag moves the others along.
  useLayoutEffect(() => {
    const name = nameRef.current;
    const list = flagsRef.current;
    const flag = pointed && list?.querySelector<HTMLElement>(`[data-flag="${pointed}"]`);
    if (!name || !list || !flag) return;
    const middle = flag.offsetLeft + (flag.offsetWidth - name.offsetWidth) / 2;
    const room = list.offsetLeft + list.offsetWidth - name.offsetWidth;
    name.style.left = `${Math.max(list.offsetLeft, Math.min(room, middle))}px`;
    name.style.top = `${flag.offsetTop - name.offsetHeight - NAME_GAP_PX}px`;
  }, [pointed, found]);

  // A tapped flag keeps its name until something else is tapped.
  useEffect(() => {
    if (!pointed) return;
    const onDown = (event: PointerEvent) => {
      if (flagsRef.current?.contains(event.target as Node)) return;
      setPointed(undefined);
      onPoint(undefined);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [pointed, onPoint]);

  const hidden = total - found.length;
  return (
    <div className="fill-flags">
      <h2 className="fill-flags-head">
        Found <span className="fill-flags-count">{found.length}</span>
      </h2>
      {found.length === 0 && <p className="fill-flags-none note">None yet</p>}
      <ul
        ref={flagsRef}
        className="fill-flags-row"
        aria-label="Countries found"
        onPointerOver={(event) => event.pointerType !== 'touch' && point(flagAt(event))}
        onPointerLeave={(event) => event.pointerType !== 'touch' && point(undefined)}
        onClick={(event) => point(flagAt(event))}
      >
        {found.toReversed().map((id) => (
          <li
            key={id}
            data-flag={id}
            className={`fill-flag${id === pointed ? ' fill-flag--pointed' : ''}`}
          >
            <FlagImage id={id} alt={nameOf(id)} size="fill" />
          </li>
        ))}
      </ul>
      {pointed && (
        // The flag's alt text says it to screen readers.
        <span ref={nameRef} className="fill-flag-name" aria-hidden="true">
          {nameOf(pointed)}
        </span>
      )}
      <h2 className="fill-flags-head">
        Still hidden <span className="fill-flags-count">{hidden}</span>
      </h2>
      <div className="fill-flags-row" aria-hidden="true">
        {Array.from({ length: hidden }, (_, i) => (
          <svg key={i} className="fill-unknown" viewBox="0 0 30 20">
            {i === 0 && (
              <defs>
                <pattern
                  id={hatchId}
                  width="3.4"
                  height="3.4"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <path className="fill-unknown-hatch" d="M0 0V3.4" />
                </pattern>
              </defs>
            )}
            <rect
              className="fill-unknown-land"
              x="0.75"
              y="0.75"
              width="28.5"
              height="18.5"
              fill={`url(#${hatchId})`}
            />
            <ellipse className="fill-unknown-clear" cx="15" cy="10" rx="6.5" ry="7" />
            <text className="fill-unknown-mark" x="15" y="15" textAnchor="middle">
              ?
            </text>
          </svg>
        ))}
      </div>
    </div>
  );
}

export default FlagPanel;
