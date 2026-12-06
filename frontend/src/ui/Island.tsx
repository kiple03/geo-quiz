import { useEffect, useState, type CSSProperties } from 'react';
import './Island.css';
import { COLUMNS, ROWS, SCALE, islandKey, islandShape, type IslandShape } from './islandShape';
import { loadContours, type Contours } from './loadContours';

/** Islands already worked out, by key: the header, a page and a board share them. */
const shapes = new Map<string, IslandShape>();
/** Typing on Register makes one per name typed: start again past this many. */
const MAX_SHAPES = 64;
let contoursLoaded: Contours | null = null;

function shapeFor(contours: Contours, key: string): IslandShape {
  let shape = shapes.get(key);
  if (!shape) {
    if (shapes.size >= MAX_SHAPES) shapes.clear();
    shape = islandShape(contours, key);
    shapes.set(key, shape);
  }
  return shape;
}

/**
 * A name's island once d3-contour has loaded (null until then, and for an empty name).
 * Once it has, a new name's island is there in the same render.
 */
function useIslandShape(name: string): IslandShape | null {
  const key = islandKey(name);
  const [loaded, setLoaded] = useState(contoursLoaded !== null);
  useEffect(() => {
    if (!key || contoursLoaded) return;
    let current = true;
    loadContours().then(
      (contours) => {
        contoursLoaded = contours;
        if (current) setLoaded(true);
      },
      // The chunk didn't load: no island for now; the next name tries again.
      () => {},
    );
    return () => {
      current = false;
    };
  }, [key]);
  if (!key || !loaded || !contoursLoaded) return null;
  return shapeFor(contoursLoaded, key);
}

const tintStyle = (shape: IslandShape) =>
  ({ '--island-tint': `var(--tint-${shape.tint})` }) as CSSProperties;

const lineStyle = (longest: number, delay = 0) =>
  ({ '--island-length': longest, animationDelay: `${delay}s` }) as CSSProperties;

const WIDTH = COLUMNS * SCALE;
const HEIGHT = ROWS * SCALE;
/** Room under the island for the name. */
const NAME_ROOM = 34;

interface IslandProps {
  name: string;
  /** Letter the name under it (Register) and mark the highest point with its height. */
  lettered?: boolean;
  className?: string;
}

/**
 * The player's island (ADR 0018): coast, contour lines and the highest point, grown from
 * the name and drawn in whenever the name changes (the animation setting shows it at
 * once). An empty name shows open sea. Decoration only: hidden from screen readers.
 */
export function Island({ name, lettered = false, className }: IslandProps) {
  const shape = useIslandShape(name);
  const key = islandKey(name);
  const height = HEIGHT + (lettered ? NAME_ROOM : 0);
  return (
    <svg
      className={`island${className ? ` ${className}` : ''}`}
      viewBox={`0 0 ${WIDTH} ${height}`}
      aria-hidden="true"
      focusable="false"
    >
      {shape ? (
        // A new key draws the new island in from the start.
        <g key={key} className="island-drawing" style={tintStyle(shape)}>
          {shape.sea.map((level, i) => (
            <path key={i} className={`island-sea island-sea-${i + 1}`} d={level.d} />
          ))}
          <path
            className="island-coast island-line"
            d={shape.coast.d}
            style={lineStyle(shape.coast.longest)}
          />
          {shape.levels.map((level, i) => (
            <path
              key={i}
              className="island-level island-line"
              d={level.d}
              style={lineStyle(level.longest, 0.15 + i * 0.1)}
            />
          ))}
          {lettered && shape.peak && (
            <g className="island-peak">
              <path d={`M${shape.peak.x} ${shape.peak.y - 5}l4 7h-8z`} />
              <text x={shape.peak.x + 7} y={shape.peak.y + 2}>
                {shape.peak.metres}
              </text>
            </g>
          )}
        </g>
      ) : (
        !key && (
          // No name yet: open water, where the island will rise.
          <g className="island-open-sea">
            {[0.62, 0.44, 0.26].map((r) => (
              <ellipse
                key={r}
                cx={WIDTH / 2}
                cy={HEIGHT / 2}
                rx={(WIDTH / 2) * r}
                ry={(HEIGHT / 2) * r}
              />
            ))}
          </g>
        )
      )}
      {lettered && (
        <text className="island-name" x={WIDTH / 2} y={height - 8} textAnchor="middle">
          {name.trim().toUpperCase() || '…'}
        </text>
      )}
    </svg>
  );
}

/**
 * The player's mark: their island's coast, small, beside their name (the header's menu,
 * their leaderboard row). Keeps its room while the island loads. Hidden from screen
 * readers: the name and "(you)" say it.
 */
export function IslandMark({ name, className }: { name: string; className?: string }) {
  const shape = useIslandShape(name);
  return (
    <span className={`island-mark${className ? ` ${className}` : ''}`} aria-hidden="true">
      {shape && (
        <svg viewBox={shape.mark.viewBox} focusable="false" style={tintStyle(shape)}>
          <path d={shape.mark.d} />
        </svg>
      )}
    </span>
  );
}
