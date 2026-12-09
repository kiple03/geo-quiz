import { useMemo, useState, type CSSProperties } from 'react';
import { requireDataset } from '../../data/load';
import { useGameData } from '../../data/gameDataContext';
import { findRegionBySlug, WORLD_TINT } from '../../game/regions';
import { useRoughGenerator } from '../../ui/useRoughGenerator';
import { REGION_OPTIONS, WORLD } from '../regionChoice';
import { drawBookSketch, drawSwipe, type BookSketch, type SketchStroke } from './bookDrawing';
import './RegionBook.css';

interface RegionBookProps {
  /** The chosen option (a region's slug, WORLD for the whole world); null for several. */
  checked: string | null;
  onChoose: (value: string) => void;
}

/** Small turns and lifts for the title's letters, the same on every visit. */
function letterJitter(text: string, seed: number) {
  let state = seed * 97 + 13;
  const next = () => (state = (state * 16807) % 2147483647) / 2147483647 - 0.5;
  return [...text].map(() => ({ turn: next() * 3, lift: next() * 3 }));
}

function Strokes({ strokes }: { strokes: readonly SketchStroke[] }) {
  return strokes.map(({ d, kind }, i) => (
    <path key={i} className={`book-${kind}`} d={d} pathLength={1} />
  ));
}

/** The land with rings round its coast, as engravers drew the sea, then its sketch. */
function Plate({ sketch }: { sketch: BookSketch }) {
  return (
    <svg
      className="book-plate"
      viewBox={`0 0 ${sketch.width} ${sketch.height}`}
      aria-hidden="true"
      focusable="false"
    >
      {[26, 21, 15, 11, 6, 3].map((width, i) => (
        <path
          key={width}
          className={i % 2 ? 'book-ring-gap' : 'book-ring'}
          d={sketch.land}
          style={{ strokeWidth: width }}
        />
      ))}
      <path className="book-land" d={sketch.land} />
      <path className="book-wash" d={sketch.land} />
      <g className="book-drawn">
        <Strokes strokes={sketch.strokes} />
      </g>
      {sketch.seas.map(({ name, x, y }) => (
        <text key={name} className="book-sea" x={x} y={y} textAnchor="middle">
          {name}
        </text>
      ))}
      {sketch.north && (
        <text className="book-north" x={sketch.north.x} y={sketch.north.y} textAnchor="middle">
          N
        </text>
      )}
    </svg>
  );
}

/**
 * The home page's region choice (ADR 0024): an old atlas, open at the chosen region,
 * with the regions as paper slips between its pages. A region's spread has its name,
 * lettered by hand on a swipe of its colour, and the number of countries on the left
 * page, and a sketch of the region alone on the right; the whole world is sketched
 * across both pages. Choosing turns the page. The slips are a radio group; the drawings
 * are decoration. The sketches show once the world map and Rough.js have loaded.
 */
function RegionBook({ checked, onChoose }: RegionBookProps) {
  const data = useGameData(['world']);
  const ready = data.status === 'ready' ? data.data : null;
  const generator = useRoughGenerator();

  // Several regions (a link from such a round): the book shows the world, no slip is chosen.
  const value = checked ?? WORLD;
  const region = value === WORLD ? null : (findRegionBySlug(value) ?? null);
  const index = REGION_OPTIONS.findIndex((option) => option.value === value);
  const label = REGION_OPTIONS[index]?.label ?? 'Whole world';
  const tint = region?.tint ?? WORLD_TINT;

  // A turn of the page for each new choice: forwards to a later slip, back to an earlier one.
  const [page, setPage] = useState({ value, index, turns: 0, back: false });
  if (page.value !== value) {
    setPage({ value, index, turns: page.turns + 1, back: index < page.index });
  }

  const sketch = useMemo(
    () =>
      ready && generator
        ? drawBookSketch(
            generator,
            requireDataset(ready, 'world'),
            ready.countries,
            region,
            index + 3,
          )
        : null,
    [ready, generator, region, index],
  );
  const swipe = useMemo(
    () => (generator ? drawSwipe(generator, index + 7) : null),
    [generator, index],
  );
  const count = ready?.countries.filter((c) => !region || c.region === region.name).length;
  const countLine = count === undefined ? ' ' : `${count} countries`;

  return (
    <div className="region-book" style={{ '--book-tint': `var(--tint-${tint})` } as CSSProperties}>
      <fieldset className="book-slips">
        <legend className="visually-hidden">Region</legend>
        {REGION_OPTIONS.map((option) => {
          const optionTint =
            option.value === WORLD ? WORLD_TINT : findRegionBySlug(option.value)?.tint;
          return (
            <label
              key={option.value}
              className="book-slip"
              style={{ '--slip-tint': `var(--tint-${optionTint})` } as CSSProperties}
            >
              <input
                type="radio"
                name="region"
                value={option.value}
                checked={checked === option.value}
                onChange={() => onChoose(option.value)}
                // The slip is narrow: "World" on it, "Whole world" its name.
                aria-label={option.value === WORLD ? option.label : undefined}
              />
              <span>{option.value === WORLD ? 'World' : option.label}</span>
            </label>
          );
        })}
      </fieldset>
      <div className="book-cover">
        <span className="book-corner book-corner--tl" />
        <span className="book-corner book-corner--tr" />
        <span className="book-corner book-corner--bl" />
        <span className="book-corner book-corner--br" />
        <svg className="book-defs" aria-hidden="true" focusable="false">
          <filter id="book-ink" x="-5%" y="-20%" width="110%" height="140%">
            <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves={1} seed={3} />
            <feDisplacementMap in="SourceGraphic" scale="1.8" />
          </filter>
        </svg>
        {/* Keyed by the choice, so the drawing draws itself again on every new page. */}
        <div
          key={value}
          className={[
            'book-leaves',
            region ? '' : 'book-leaves--spread',
            page.turns > 0 ? 'book-leaves--turned' : '',
          ].join(' ')}
          style={{ '--letters': label.length } as CSSProperties}
        >
          {region ? (
            <>
              <div className="book-page book-page--left">
                <div className="book-title-block">
                  {swipe && (
                    <svg
                      className="book-swipe"
                      viewBox="0 0 300 60"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <Strokes strokes={swipe} />
                    </svg>
                  )}
                  <p className="book-title">
                    <span className="visually-hidden">{label}</span>
                    {letterJitter(label.toUpperCase(), index).map(({ turn, lift }, i) => (
                      <span
                        key={i}
                        aria-hidden="true"
                        style={
                          {
                            transform: `translateY(${lift}px) rotate(${turn}deg)`,
                            '--i': i,
                          } as CSSProperties
                        }
                      >
                        {label.toUpperCase()[i]}
                      </span>
                    ))}
                  </p>
                </div>
                <p className="book-count note">{countLine}</p>
              </div>
              <div className="book-page book-page--right">
                {sketch && <Plate sketch={sketch} />}
              </div>
            </>
          ) : (
            <>
              <div className="book-page book-page--left" />
              <div className="book-page book-page--right" />
              <div className="book-spread">
                {sketch && <Plate sketch={sketch} />}
                <div className="book-cartouche">
                  <p className="book-cartouche-name">{label}</p>
                  <p className="book-count note">{countLine}</p>
                </div>
              </div>
            </>
          )}
        </div>
        {page.turns > 0 && (
          <span
            key={page.turns}
            className={page.back ? 'book-leaf book-leaf--back' : 'book-leaf'}
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
}

export default RegionBook;
