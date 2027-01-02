import { useId, useRef, useState } from 'react';
import FlagBoard, { FoundFlag, type FlagBoardProps } from './FlagBoard';
import UnknownLand from './UnknownLand';

export interface RegionFound {
  name: string;
  label: string;
  /** Its countries found, in the order they were. */
  found: readonly string[];
  total: number;
}

interface WorldFlagsProps extends FlagBoardProps {
  regions: readonly RegionFound[];
  /** A phone: one slim row under the map, and the open region's flags under it. */
  slim?: boolean;
  /** Typing on a phone: nothing is open, as the map needs the room. */
  closed?: boolean;
}

/** Flags on a closed region's row, at most: CSS shows as many as fit. */
const NEWEST = 12;

/**
 * The world game's countries (issue #138): a row per region with its newest flags and "14 of
 * 54". Its button opens it, and closes the one open, to show all its flags and a piece of
 * unknown land for each country still hidden. Typing never opens or closes one, so nothing
 * moves.
 */
function WorldFlags({ regions, slim = false, closed = false, nameOf, onPoint }: WorldFlagsProps) {
  const id = useId();
  const [opened, setOpened] = useState<string | undefined>();
  // What was pressed with: not every browser says it on the click (Safari).
  const pressedWith = useRef('');
  return (
    <FlagBoard
      className={`fill-flags--world${slim ? ' fill-flags--slim' : ''}`}
      nameOnTop={slim}
      nameOf={nameOf}
      onPoint={onPoint}
    >
      <ul className="fill-parts" aria-label="Found by region">
        {regions.map(({ name, label, found, total }) => {
          const open = !closed && name === opened;
          const newest = found.toReversed();
          return (
            <li key={name} className="fill-part">
              <div className="fill-part-row">
                <button
                  type="button"
                  className="fill-part-name"
                  aria-expanded={open}
                  aria-controls={open ? `${id}${name}` : undefined}
                  onClick={() => setOpened(open ? undefined : name)}
                >
                  <svg className="fill-part-arrow" viewBox="0 0 10 10" aria-hidden="true">
                    <path d="M3 1L7.5 5 3 9" />
                  </svg>
                  {label}
                </button>
                {!open && (
                  <ul
                    className="fill-part-newest"
                    aria-label={`Newest in ${label}`}
                    // A mouse names a flag by pointing at it, so its click opens the region,
                    // like the rest of the row. A tap names it.
                    onPointerDown={(event) => {
                      pressedWith.current = event.pointerType;
                    }}
                    onClick={() => {
                      if (pressedWith.current === 'mouse') setOpened(name);
                    }}
                  >
                    {newest.slice(0, NEWEST).map((country) => (
                      <FoundFlag key={country} id={country} name={nameOf(country)} />
                    ))}
                  </ul>
                )}
                <span className="fill-part-count figure">
                  <strong>{found.length}</strong>
                  <span className="fill-part-of">
                    <span className="fill-count-wide"> of </span>
                    <span className="fill-count-narrow" aria-hidden="true">
                      /
                    </span>
                    {total}
                  </span>
                </span>
              </div>
              {open && (
                <ul id={`${id}${name}`} className="fill-flags-row" aria-label={`Found in ${label}`}>
                  {newest.map((country) => (
                    <FoundFlag key={country} id={country} name={nameOf(country)} />
                  ))}
                  <UnknownLand count={total - found.length} />
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </FlagBoard>
  );
}

export default WorldFlags;
