import { geoDistance, geoInterpolate } from 'd3-geo';
import { useId, useLayoutEffect, useRef } from 'react';
import type { WorldTopology } from '../../data/types';
import { useNight } from '../../map/paper/paperColors';
import { motionEnabled, useMotion } from '../../settings/motion';
import { letterSize, NAMES_FROM, namePlace, OCEAN_NAMES } from '../globe/oceanNames';
import { PAD, ticks, useGlobePrint, VIEW } from '../globe/useGlobePrint';
import {
  globePoint,
  globeShapes,
  graticulePath,
  landPath,
  RADIUS,
  SIZE,
  type Centre,
} from '../start/globeDrawing';
import type { InsetMark } from './marks';

/** How long the globe takes to turn to an answer. */
export const FACE_MS = 900;
/** The country is shown this long on the globe before the flat map takes over. */
export const FACE_HOLD_MS = 350;
/** While a question is asked the globe turns this long, slower and slower, then rests. */
const IDLE_MS = 8000;
/** How far it turns then: the whole world by this many degrees, a region to its centre. */
const IDLE_TURN = 40;
/** The slow turn is drawn this often at most: nobody sees the difference, a phone does. */
const IDLE_FRAME_MS = 1000 / 30;

/** The globe's radius as a share of the smaller side of its box. */
export const GLOBE_SHARE = RADIUS / VIEW;
const RING = 12;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;

interface InsetGlobeProps {
  world: WorldTopology;
  /** The middle of the round's area, where the globe comes to rest. */
  centre: Centre;
  /** Whether the round is on the whole world: then the globe goes on round. */
  wholeWorld: boolean;
  /** The question; a new one starts the slow turn again. */
  question: string;
  /** Countries to mark: earlier answers, and the one the globe turns to. */
  marks: readonly InsetMark[];
  /** Answered: the place to turn to. The same array until it changes. */
  face: Centre | undefined;
  /** Covered by the flat map: nothing is drawn. */
  hidden: boolean;
  /** The smaller side of its box, px: hatching and rings keep their size. */
  side: number;
  /** The globe has turned to `face` and shown it for a moment. */
  onFaced: () => void;
}

/**
 * The globe beside a question (ADR 0038): it turns a little and comes to rest, always
 * the same way whatever the answer is, and turns to the answer once there is one. Paths
 * are set on the elements frame by frame, not through React.
 *
 * It is printed like the paper map (ADR 0048): a worker draws it, one picture after another as
 * fast as it can, and the marks and names in the SVG over it move with the picture shown.
 * Where there are no workers it is drawn plainly, in the SVG.
 */
function InsetGlobe(props: InsetGlobeProps) {
  const { world, centre, wholeWorld, question, marks, face, hidden, side, onFaced } = props;
  const svgRef = useRef<SVGSVGElement>(null);
  const globeRef = useRef<HTMLCanvasElement>(null);
  const coverRef = useRef<HTMLCanvasElement>(null);
  const night = useNight();
  const layerRef = useRef<HTMLDivElement>(null);
  // What to do with each picture shown.
  const shown = useRef<(centre: Centre) => void>(() => {});
  const { printed, print } = useGlobePrint(
    { layer: layerRef, globe: globeRef, cover: coverRef },
    ({ centre: at }) => shown.current(at),
  );
  // The size and theme to draw in.
  const look = useRef({ side, night });
  const facing = useRef<Centre>([centre[0] - IDLE_TURN, centre[1]]);
  const { enabled } = useMotion();
  const hatchId = useId();
  const faced = useRef(onFaced);
  useLayoutEffect(() => {
    faced.current = onFaced;
  });

  // A new size or theme: the same globe again.
  useLayoutEffect(() => {
    look.current = { side, night };
    if (printed && !hidden) print({ world, centre: facing.current, side, night });
  }, [world, side, night, printed, hidden, print]);

  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg || hidden) return;
    const shapes = globeShapes(world);
    const marked = [...svg.querySelectorAll<SVGPathElement>('[data-mark]')].map((path) => ({
      path,
      shape: shapes.filter((s) => s.id === path.dataset.mark),
    }));
    const rings = [...svg.querySelectorAll<SVGCircleElement>('[data-ring]')].map((ring) => ({
      ring,
      at: marks.find((m) => m.id === ring.dataset.ring)?.lonLat,
    }));
    const drawMarks = (to: Centre) => {
      OCEAN_NAMES.forEach((name, i) => {
        const line = svg.querySelector(`[data-line="${i}"]`);
        if (!line) return; // The globe is too small for names.
        const { d, opacity } = namePlace(name, to);
        line.setAttribute('d', d);
        svg.querySelector(`[data-name="${i}"]`)?.setAttribute('opacity', String(opacity));
      });
      for (const { path, shape } of marked) path.setAttribute('d', landPath(shape, to));
      for (const { ring, at } of rings) {
        const point = at ? globePoint(at, to) : null;
        ring.setAttribute('visibility', point ? 'visible' : 'hidden');
        if (point) ring.setAttribute('transform', `translate(${point[0]}, ${point[1]})`);
      }
    };
    shown.current = drawMarks;
    const draw = (to: Centre) => {
      facing.current = to;
      if (printed) {
        print({ world, centre: to, ...look.current });
        return;
      }
      svg.querySelector('[data-part="graticule"]')?.setAttribute('d', graticulePath(to));
      svg.querySelector('[data-part="land"]')?.setAttribute('d', landPath(shapes, to));
      drawMarks(to);
    };

    if (!motionEnabled()) {
      draw(centre);
      return;
    }
    const from = facing.current;
    const to: Centre = face ?? (wholeWorld ? [from[0] + IDLE_TURN, centre[1]] : centre);
    const turnMs = face ? FACE_MS : IDLE_MS;
    const ease = face ? easeInOut : easeOut;
    const still = geoDistance(from, to) < 1e-6;
    const between = geoInterpolate(from, to);
    draw(from);
    const start = performance.now();
    let drawn = start;
    let frame = 0;
    let hold: ReturnType<typeof setTimeout> | undefined;
    const step = (now: number) => {
      const t = still ? 1 : Math.min(1, (now - start) / turnMs);
      if (face || t === 1 || now - drawn >= IDLE_FRAME_MS) {
        drawn = now;
        draw(t === 1 ? to : (between(ease(Math.max(0, t))) as Centre));
      }
      if (t < 1) frame = requestAnimationFrame(step);
      else if (face) hold = setTimeout(() => faced.current(), FACE_HOLD_MS);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(hold);
    };
  }, [world, centre, wholeWorld, question, marks, face, hidden, enabled, printed, print]);

  const unit = VIEW / Math.max(1, side);
  return (
    <div ref={layerRef} className="inset-globe">
      {printed && <canvas ref={globeRef} style={{ width: side, height: side }} />}
      <svg
        ref={svgRef}
        viewBox={`${-PAD} ${-PAD} ${VIEW} ${VIEW}`}
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          {(['ok', 'wrong'] as const).map((kind) => (
            <pattern
              key={kind}
              id={`${hatchId}-${kind}`}
              patternUnits="userSpaceOnUse"
              width="5"
              height="5"
              patternTransform={`rotate(45) scale(${unit})`}
            >
              <rect className={`inset-map-hatch-line--${kind}`} width="1.4" height="5" />
            </pattern>
          ))}
        </defs>
        {!printed && (
          <>
            <circle className="inset-globe-sea" cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} />
            <path className="inset-globe-graticule" data-part="graticule" />
            <path className="inset-globe-land" data-part="land" />
          </>
        )}
        {printed &&
          side >= NAMES_FROM &&
          OCEAN_NAMES.map(({ text, size }, i) => (
            <g key={i}>
              <path id={`${hatchId}-line-${i}`} data-line={i} fill="none" />
              <text data-name={i} className="inset-globe-name" fontSize={letterSize(size, unit)}>
                <textPath href={`#${hatchId}-line-${i}`} startOffset="50%" textAnchor="middle">
                  {text}
                </textPath>
              </text>
            </g>
          ))}
        {marks.map(({ id, kind, hatch }) => (
          <g key={id}>
            <path data-mark={id} className={`inset-map-answer inset-map-answer--${kind}`} />
            {hatch && (
              <path
                data-mark={id}
                className="inset-map-hatching"
                fill={`url(#${hatchId}-${hatch})`}
              />
            )}
          </g>
        ))}
        <circle className="inset-globe-rim" cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} />
        {printed && <path className="inset-globe-ticks" d={ticks(unit)} />}
        {marks
          .filter((m) => m.current && m.span * (GLOBE_UNITS * side) < 20)
          .map(({ id, kind }) => (
            <circle
              key={id}
              data-ring={id}
              className={`inset-map-ring inset-map-ring--${kind}`}
              r={RING * unit}
            />
          ))}
      </svg>
      {printed && <canvas ref={coverRef} style={{ width: side, height: side }} />}
    </div>
  );
}

/**
 * Px per map unit, per px of the box's side, at the middle of the globe: the flat map is
 * about 178 units to a radian, the globe one radius.
 */
export const GLOBE_UNITS = GLOBE_SHARE / 178;

export default InsetGlobe;
