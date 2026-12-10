import { useId, useMemo, type CSSProperties } from 'react';
import { useGameData } from '../../data/gameDataContext';
import { findRegionBySlug, regionsLabel, WORLD_TINT } from '../../game/regions';
import { useRoughGenerator } from '../../ui/useRoughGenerator';
import { REGION_OPTIONS, WORLD } from '../regionChoice';
import BookGlobe from './BookGlobe';
import { drawSwatch, SWATCH_BOX, type SwatchStroke } from './keySwatch';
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

const tintOf = (value: string) =>
  value === WORLD ? WORLD_TINT : (findRegionBySlug(value)?.tint ?? WORLD_TINT);

function Swatch({ strokes }: { strokes: readonly SwatchStroke[] | undefined }) {
  return (
    <svg
      className="book-swatch"
      viewBox={`0 0 ${SWATCH_BOX.width} ${SWATCH_BOX.height}`}
      aria-hidden="true"
      focusable="false"
    >
      {strokes?.map(({ d, kind }, i) => (
        <path key={i} className={`book-swatch-${kind}`} d={d} />
      ))}
    </svg>
  );
}

/**
 * The home page's region choice (ADR 0028, which replaces ADR 0024's slips): an old
 * atlas open at two pages. The left page is a map key, a hand-drawn swatch per region
 * (hatched, filled when chosen) with its name and how many countries a round there can
 * ask; its rows are the radios. The right page is a globe that turns to the chosen
 * region, its name lettered round the rim; the whole world keeps turning slowly. On a
 * phone it is one page, the key above the globe. A link with several regions checks no
 * row, and the globe faces their middle with their names on the rim.
 */
function RegionBook({ checked, regions, territories, onChoose }: RegionBookProps) {
  const data = useGameData();
  const countries = data.status === 'ready' ? data.data.countries : null;
  const generator = useRoughGenerator();
  const id = useId();

  const value = checked ?? WORLD;
  const several = checked === null ? regions : [];
  const name =
    regionsLabel(several) ??
    REGION_OPTIONS.find((option) => option.value === value)?.label ??
    'Whole world';

  // Every row's swatch hatched and filled, drawn once: a choice only swaps them.
  const swatches = useMemo(
    () =>
      generator &&
      REGION_OPTIONS.map((_, i) => ({
        hatched: drawSwatch(generator, i + 3, false),
        filled: drawSwatch(generator, i + 3, true),
      })),
    [generator],
  );

  const countFor = (optionValue: string) => {
    if (!countries) return ' ';
    const region = optionValue === WORLD ? null : findRegionBySlug(optionValue);
    const n = countries.filter(
      (c) => (!region || c.region === region.name) && (territories || c.isCountry),
    ).length;
    return territories ? `${n} with territories` : `${n} ${n === 1 ? 'country' : 'countries'}`;
  };

  return (
    <div
      className="region-book"
      style={
        { '--book-tint': `var(--tint-${checked ? tintOf(checked) : WORLD_TINT})` } as CSSProperties
      }
    >
      <div className="book-cover">
        <span className="book-corner book-corner--tl" />
        <span className="book-corner book-corner--tr" />
        <span className="book-corner book-corner--bl" />
        <span className="book-corner book-corner--br" />
        <div className="book-leaves">
          <div className="book-page book-page--left">
            <fieldset className="book-key">
              <legend className="book-key-title">
                <span aria-hidden="true">Key</span>
                <span className="visually-hidden">Region</span>
              </legend>
              {REGION_OPTIONS.map((option, i) => {
                const on = checked === option.value;
                return (
                  <label
                    key={option.value}
                    className="book-key-row"
                    style={{ '--row-tint': `var(--tint-${tintOf(option.value)})` } as CSSProperties}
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
                    <Swatch strokes={on ? swatches?.[i].filled : swatches?.[i].hatched} />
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
          </div>
        </div>
      </div>
    </div>
  );
}

export default RegionBook;
