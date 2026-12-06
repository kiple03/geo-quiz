import { useEffect, useId, useState, type CSSProperties } from 'react';
import { loadContours } from '../../ui/loadContours';
import { COLUMNS, ROWS, SCALE, edgeShape, type EdgeShape } from './edgeShape';
import './motifs.css';

const WIDTH = COLUMNS * SCALE;
const HEIGHT = ROWS * SCALE;

/** After a failed load, try again this much later, like the player's island. */
const RETRY_MS = 30_000;
const MAX_ATTEMPTS = 4;

/** Worked out once: the land is always the same. */
let loaded: EdgeShape | null = null;

const lineStyle = (longest: number, delay = 0) =>
  ({ '--edge-length': longest, animationDelay: `${delay}s` }) as CSSProperties;

/**
 * Off the map, the not found page's motif (ADR 0018, "A motif per page"): charted land
 * on the left whose coast and contour lines run out to the right into a dotted coast and
 * hatching, with "Terra incognita" lettered across the unknown. The land inks in when it
 * first shows (the animation setting shows it at once). Decoration only: the page's
 * text says where the player is.
 */
export function Edge() {
  // An object, not a function, so it can be kept in state as it is.
  const [shape, setShape] = useState<EdgeShape | null>(loaded);
  // Bumped to load again after a failed load.
  const [attempt, setAttempt] = useState(1);
  useEffect(() => {
    if (loaded) return;
    let current = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    loadContours().then(
      (contours) => {
        loaded ??= edgeShape(contours);
        if (current) setShape(loaded);
      },
      () => {
        // The chunk didn't load (e.g. a deploy since the page opened): only the unknown,
        // hatching and the lettering, for now, and another try later.
        if (current && attempt < MAX_ATTEMPTS) {
          retry = setTimeout(() => setAttempt((n) => n + 1), RETRY_MS);
        }
      },
    );
    return () => {
      current = false;
      clearTimeout(retry);
    };
  }, [attempt]);

  const id = useId().replace(/[^\w-]/g, '');
  const charted = `edge-charted${id}`;
  const unknown = `edge-unknown${id}`;
  const hatch = `edge-hatch${id}`;

  return (
    <svg className="edge" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true" focusable="false">
      <defs>
        {/* Charted land fades out from about the middle; the unknown fades in after it. */}
        <linearGradient id={`${charted}-fade`} x1="0" x2="1">
          <stop offset="0.45" stopColor="#fff" />
          <stop offset="0.72" stopColor="#000" />
        </linearGradient>
        <mask id={charted}>
          <rect width={WIDTH} height={HEIGHT} fill={`url(#${charted}-fade)`} />
        </mask>
        <linearGradient id={`${unknown}-fade`} x1="0" x2="1">
          <stop offset="0.5" stopColor="#000" />
          <stop offset="0.8" stopColor="#fff" />
        </linearGradient>
        <mask id={unknown}>
          <rect width={WIDTH} height={HEIGHT} fill={`url(#${unknown}-fade)`} />
        </mask>
        <pattern
          id={hatch}
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <path className="edge-hatch-line" d="M0 0v8" />
        </pattern>
      </defs>
      <g mask={`url(#${unknown})`}>
        <rect className="edge-unknown" width={WIDTH} height={HEIGHT} fill={`url(#${hatch})`} />
        {shape && <path className="edge-dotted-coast" d={shape.coast.d} />}
      </g>
      {shape && (
        <g mask={`url(#${charted})`}>
          <path
            className="edge-coast edge-line"
            d={shape.coast.d}
            style={lineStyle(shape.coast.longest)}
          />
          {shape.levels.map((level, i) => (
            <path
              key={i}
              className="edge-level edge-line"
              d={level.d}
              style={lineStyle(level.longest, 0.2 + i * 0.12)}
            />
          ))}
        </g>
      )}
      <text
        className="edge-lettering"
        x={WIDTH * 0.74}
        y={HEIGHT * 0.5}
        textAnchor="middle"
        transform={`rotate(-8 ${WIDTH * 0.74} ${HEIGHT * 0.5})`}
      >
        Terra incognita
      </text>
    </svg>
  );
}
