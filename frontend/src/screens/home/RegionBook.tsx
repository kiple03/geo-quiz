import { useId, type CSSProperties } from 'react';
import { useGameData } from '../../data/gameDataContext';
import { regionsLabel, WORLD_TINT } from '../../game/regions';
import { placesIn, REGION_OPTIONS, regionTint, WORLD } from '../regionChoice';
import BookCounts from './BookCounts';
import BookGlobe from './BookGlobe';
import GlobeRibbon from './GlobeRibbon';
import RegionSwatch from './RegionSwatch';
import './RegionBook.css';

interface RegionBookProps {
  /** The chosen option (a region's slug, WORLD for the whole world); null for several. */
  checked: string | null;
  /** The regions the games are for (names; empty for the world), which `checked` stands for. */
  regions: readonly string[];
  /** Whether territories are asked (ADR 0027): the counts and the globe follow it. */
  territories: boolean;
  onChoose: (value: string) => void;
}

/**
 * The home page's region choice (ADR 0028, which replaces ADR 0024's slips): an old
 * atlas open at two pages. The left page is a map key, a hand-drawn swatch per region
 * (hatched, filled when chosen) with its name and how many countries a round there can
 * ask; its rows are the radios. The right page is a globe that turns to the chosen
 * region, its name lettered round the rim; the whole world keeps turning slowly. Under it are
 * a logged-in player's counts (ADR 0057), and a ribbon to their globe hangs from the cover (ADR 0058). On a
 * phone it is one page, the key above the globe. A link with several regions checks no
 * row, and the globe faces their middle with their names on the rim.
 */
function RegionBook({ checked, regions, territories, onChoose }: RegionBookProps) {
  const data = useGameData();
  const countries = data.status === 'ready' ? data.data.countries : null;
  const id = useId();

  const value = checked ?? WORLD;
  const several = checked === null ? regions : [];
  const name =
    regionsLabel(several) ??
    REGION_OPTIONS.find((option) => option.value === value)?.label ??
    'Whole world';

  const countFor = (optionValue: string) => {
    if (!countries) return ' ';
    const n = placesIn(countries, optionValue, territories);
    return territories ? `${n} with territories` : `${n} ${n === 1 ? 'country' : 'countries'}`;
  };

  return (
    <div
      className="region-book"
      data-intro="region"
      style={
        {
          '--book-tint': `var(--tint-${checked ? regionTint(checked) : WORLD_TINT})`,
        } as CSSProperties
      }
    >
      <div className="book-cover">
        <span className="book-corner book-corner--tl" />
        <span className="book-corner book-corner--tr" />
        <span className="book-corner book-corner--bl" />
        <span className="book-corner book-corner--br" />
        <div className="book-leaves">
          <div className="book-page book-page--left">
            <fieldset className="book-key" data-intro-show="region">
              <legend className="book-key-title">Pick a region</legend>
              {REGION_OPTIONS.map((option) => {
                const on = checked === option.value;
                return (
                  <label
                    key={option.value}
                    className="book-key-row"
                    style={
                      { '--row-tint': `var(--tint-${regionTint(option.value)})` } as CSSProperties
                    }
                  >
                    <input
                      type="radio"
                      name="region"
                      value={option.value}
                      checked={on}
                      onChange={() => onChoose(option.value)}
                      // The name alone: the count describes it.
                      aria-label={option.label}
                      aria-describedby={`${id}-${option.value}`}
                    />
                    <RegionSwatch value={option.value} on={on} />
                    <span className="book-key-name">{option.label}</span>
                    <span id={`${id}-${option.value}`} className="book-key-count note">
                      {countFor(option.value)}
                    </span>
                  </label>
                );
              })}
            </fieldset>
          </div>
          <div className="book-page book-page--right">
            <BookGlobe regions={regions} territories={territories} name={name} />
            <BookCounts countries={countries} regions={regions} />
            <GlobeRibbon />
          </div>
        </div>
      </div>
    </div>
  );
}

export default RegionBook;
