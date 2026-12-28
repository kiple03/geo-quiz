import { useEffect, useRef } from 'react';
import type { Country } from '../../data/types';
import { FlagImage } from '../../flags/CountryFlag';

/** Names longer than this are a little smaller: Saint Vincent and the Grenadines. */
const LONG_NAME = 20;

interface LetterPlacesProps {
  /** The letter's, by name. */
  countries: readonly Country[];
  /** The ones found, in that order. */
  found: readonly string[];
  /** The letter ended: the others, missed, are named too. */
  ended: boolean;
  /** How many countries fit at the size the places have: 2, 4, 12, 18 or 26. */
  size: number;
  onPick: (id: string) => void;
}

/**
 * A place for every country of the letter (ADR 0077), all alike until found, and filled from the
 * first: which are empty says nothing. A country's button turns the globe to it.
 */
function LetterPlaces({ countries, found, ended, size, onPick }: LetterPlacesProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const byId = new Map(countries.map((country) => [country.id, country]));
  const left = countries.filter(({ id }) => !found.includes(id));
  const named = [
    ...found.flatMap((id) => byId.get(id) ?? []).map((country) => ({ country, lost: false })),
    ...(ended ? left.map((country) => ({ country, lost: true })) : []),
  ];
  const last = ended ? undefined : found.at(-1);

  // Where the list scrolls by itself (LetterScreen.css), the place just filled stays in sight.
  useEffect(() => {
    const list = listRef.current;
    if (!list || last === undefined || list.scrollHeight <= list.clientHeight) return;
    list.querySelector('.letter-place--new')?.scrollIntoView?.({ block: 'nearest' });
  }, [last]);

  // At the end, or for another letter, it begins at its top again.
  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [countries, ended]);

  // It fades out at the edge where there is more. Set here, as it changes while scrolling.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const mark = () => {
      const more = list.scrollHeight - list.clientHeight;
      list.toggleAttribute('data-scrolls', more > 2);
      list.toggleAttribute('data-above', more > 2 && list.scrollTop > 2);
      list.toggleAttribute('data-below', more - list.scrollTop > 2);
    };
    mark();
    list.addEventListener('scroll', mark, { passive: true });
    window.addEventListener('resize', mark);
    return () => {
      list.removeEventListener('scroll', mark);
      window.removeEventListener('resize', mark);
    };
  }, [countries, ended, size]);

  return (
    <ul
      ref={listRef}
      className={`letter-places letter-places--${size}`}
      aria-label={ended ? 'The countries' : 'Countries found'}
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
      {!ended &&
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
