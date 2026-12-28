import { useEffect, useRef } from 'react';
import type { Country } from '../../data/types';
import { FlagImage } from '../../flags/CountryFlag';

/** Names longer than this are a little smaller: Saint Vincent and the Grenadines. */
const LONG_NAME = 20;

interface LetterPlacesProps {
  /** The letter's, by name. */
  countries: readonly Country[];
  /** The ones found, in that order; null: all of them, by name. */
  found: readonly string[] | null;
  /** The player gave up: the others are named too. */
  missed: boolean;
  /** How many countries fit at the size the places have: 2, 4, 12, 18 or 26. */
  size: number;
  onPick: (id: string) => void;
}

/**
 * A place for every country of the letter (ADR 0077), all alike until found, and filled from the
 * first: which are empty says nothing. A country's button turns the globe to it.
 */
function LetterPlaces({ countries, found, missed, size, onPick }: LetterPlacesProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const byId = new Map(countries.map((country) => [country.id, country]));
  const left = found ? countries.filter(({ id }) => !found.includes(id)) : [];
  const named = [
    ...(found ? found.flatMap((id) => byId.get(id) ?? []) : countries).map((country) => ({
      country,
      lost: false,
    })),
    ...(missed ? left.map((country) => ({ country, lost: true })) : []),
  ];
  const last = missed ? undefined : found?.at(-1);

  // Where the list scrolls by itself (LetterScreen.css), the place just filled stays in sight.
  useEffect(() => {
    const list = listRef.current;
    if (!list || last === undefined || list.scrollHeight <= list.clientHeight) return;
    list.querySelector('.letter-place--new')?.scrollIntoView?.({ block: 'nearest' });
  }, [last]);

  return (
    <ul
      ref={listRef}
      className={`letter-places letter-places--${size}`}
      aria-label={missed ? 'The countries' : 'Countries found'}
    >
      {named.map(({ country: { id, name }, lost }) => (
        <li
          key={id}
          className={lost ? 'letter-place--lost' : id === last ? 'letter-place--new' : undefined}
        >
          <button
            type="button"
            // The focus stays in the field, or a phone's keyboard would close.
            onPointerDown={(event) => event.preventDefault()}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onPick(id)}
          >
            <span className="letter-place-flag">
              <FlagImage id={id} size="fill" />
            </span>
            <span
              className={`letter-place-name${name.length > LONG_NAME ? ' letter-place-name--long' : ''}`}
            >
              {name}
              {lost && <span className="visually-hidden"> (missed)</span>}
            </span>
          </button>
        </li>
      ))}
      {!missed &&
        left.map((_, i) => (
          <li key={`place ${named.length + i}`} aria-hidden="true">
            <span className="letter-place-flag">
              <span className="letter-place-unknown">?</span>
            </span>
            <span className="letter-place-name letter-place-name--unknown" />
          </li>
        ))}
    </ul>
  );
}

export default LetterPlaces;
