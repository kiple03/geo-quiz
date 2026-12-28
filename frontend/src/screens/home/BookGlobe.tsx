import { geoInterpolate, geoOrthographic, geoPath } from 'd3-geo';
import { useEffect, useId, useMemo, useRef } from 'react';
import { useGameData } from '../../data/gameDataContext';
import { requireDataset } from '../../data/load';
import {
  centreFor,
  drawGlobe,
  globeScene,
  RADIUS,
  SIZE,
  type Centre,
  type GlobeFrame,
  type GlobeScene,
} from '../../game/start/globeDrawing';
import { motionEnabled, useMotion } from '../../settings/motion';

/** How long the globe takes to turn to a newly chosen region. */
export const TURN_MS = 900;
/** The whole world turns once round in this many seconds, west to east as the Earth does. */
export const WORLD_SPIN_S = 80;
/**
 * The spin is drawn anew only when its middle has moved this far (CSS px): about 12 times a second
 * on a phone, more on a large screen. Every frame kept an older phone busy all the time.
 */
const SPIN_STEP_PX = 0.35;
/** Before the page is laid out (and in jsdom) the spin is drawn this often. */
const SPIN_STEP_MS = 80;

/** Room round the globe for the degree ticks and the lettered name. */
const PAD = 110;
const NAME_RADIUS = RADIUS + 62;

/** How long the spin takes to move the middle of a globe drawn this wide by `SPIN_STEP_PX`. */
function spinStepMs(width: number): number {
  const radius = (width * RADIUS) / (SIZE + 2 * PAD);
  return radius > 0 ? (SPIN_STEP_PX / (2 * Math.PI * radius)) * WORLD_SPIN_S * 1000 : SPIN_STEP_MS;
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

const NO_LAND: GlobeScene = {
  tinted: { type: 'FeatureCollection', features: [] },
  plain: { type: 'FeatureCollection', features: [] },
  capitals: [],
};

const outline =
  geoPath(
    geoOrthographic()
      .scale(RADIUS)
      .translate([SIZE / 2, SIZE / 2]),
  )({ type: 'Sphere' }) ?? '';

/** Degree ticks round the rim: one every 5°, longer every 30°. */
const ticks = (() => {
  const c = SIZE / 2;
  const parts: string[] = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const [r1, r2] = [RADIUS + 14, RADIUS + (i % 6 === 0 ? 34 : 24)];
    const point = (r: number) =>
      `${(c + r * Math.cos(a)).toFixed(1)},${(c + r * Math.sin(a)).toFixed(1)}`;
    parts.push(`M${point(r1)}L${point(r2)}`);
  }
  return parts.join('');
})();

/** The arc over the globe that the name is lettered on, left to right. */
const nameArc = `M${SIZE / 2 - NAME_RADIUS},${SIZE / 2} A${NAME_RADIUS},${NAME_RADIUS} 0 0 1 ${SIZE / 2 + NAME_RADIUS},${SIZE / 2}`;

interface BookGlobeProps {
  /** The chosen regions; empty for the whole world. */
  regions: readonly string[];
  /** Whether territories are asked: if not, they stay untinted. */
  territories: boolean;
  /** The name lettered round the rim. */
  name: string;
}

/**
 * The region book's right page (ADR 0028): a globe that turns to the chosen region and
 * tints its countries, its name lettered round the rim over degree ticks. The whole
 * world keeps turning slowly, but rests while it is out of sight. With animations off it
 * faces the region at once and stands still. The paths are set on the elements directly,
 * frame by frame, so a turn doesn't render React 60 times a second. Decoration: the key
 * names the region.
 */
function BookGlobe({ regions, territories, name }: BookGlobeProps) {
  const data = useGameData(['world']);
  const ready = data.status === 'ready' ? data.data : null;
  const motion = useMotion();
  const key = regions.join('\n');
  const scene = useMemo(() => {
    if (!ready) return null;
    const asked = territories ? ready.countries : ready.countries.filter((c) => c.isCountry);
    return globeScene(
      requireDataset(ready, 'world'),
      asked,
      key ? key.split('\n') : [],
      'countries',
    );
  }, [ready, key, territories]);
  const target = useMemo(() => centreFor(key ? key.split('\n') : []), [key]);
  const facing = useRef<Centre>(target);
  // The centre the globe last turned to: a re-run for anything else (the land, the
  // animation setting) goes on from where it faces instead of turning back to it.
  const turnedTo = useRef<Centre>(target);
  const svg = useRef<SVGSVGElement>(null);
  const arc = `${useId()}-arc`;

  useEffect(() => {
    const draw = (centre: Centre) => {
      facing.current = centre;
      const frame = drawGlobe(scene ?? NO_LAND, centre);
      for (const part of Object.keys(frame) as (keyof GlobeFrame)[]) {
        svg.current?.querySelector(`[data-part="${part}"]`)?.setAttribute('d', frame[part]);
      }
    };
    if (!scene || !motionEnabled()) {
      draw(target);
      return;
    }
    const world = key === '';
    const turning = turnedTo.current !== target;
    turnedTo.current = target;
    const turn = geoInterpolate(facing.current, target);
    const start = performance.now();
    let raf = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let toTurn = turning;
    let inSight = true;
    /** The spin's last drawing. Null: it begins, or goes on after a rest, from where it faces. */
    let spunAt: number | null = null;
    const nextFrame = () => {
      raf = requestAnimationFrame(step);
    };
    const step = (now: number) => {
      if (toTurn) {
        // A frame's time can lie just before `start`.
        const t = Math.max(0, (now - start) / TURN_MS);
        if (t < 1) {
          draw(turn(easeInOut(t)) as Centre);
          nextFrame();
          return;
        }
        toTurn = false;
        facing.current = target;
      }
      if (!world) {
        draw(target);
        return;
      }
      const [longitude, latitude] = facing.current;
      const turned = spunAt === null ? 0 : ((now - spunAt) / 1000 / WORLD_SPIN_S) * 360;
      spunAt = now;
      draw([longitude + turned, latitude]);
      // A timer, not a look at every frame, so that the phone rests in between.
      timer = setTimeout(nextFrame, spinStepMs(svg.current?.clientWidth ?? 0));
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
    nextFrame();
    const observer =
      typeof IntersectionObserver === 'function' && svg.current
        ? new IntersectionObserver((entries) => {
            const seen = entries.at(-1)!.isIntersecting;
            if (seen === inSight) return;
            inSight = seen;
            stop();
            spunAt = null;
            if (seen) nextFrame();
          })
        : null;
    if (svg.current) observer?.observe(svg.current);
    return () => {
      observer?.disconnect();
      stop();
    };
  }, [scene, target, key, motion]);

  return (
    <svg
      ref={svg}
      className="book-globe"
      viewBox={`${-PAD} ${-PAD} ${SIZE + 2 * PAD} ${SIZE + 2 * PAD}`}
      aria-hidden="true"
      focusable="false"
    >
      <path className="book-globe-sea" d={outline} />
      <path className="book-globe-graticule" data-part="graticule" />
      <path className="book-globe-plain" data-part="plain" />
      <path className="book-globe-tinted" data-part="tinted" />
      <path className="book-globe-rim" d={outline} />
      <path className="book-globe-ticks" d={ticks} />
      <path id={arc} d={nameArc} fill="none" />
      {/* Keyed by the name, so it inks in again for each region. */}
      <text key={name} className="book-globe-name">
        <textPath href={`#${arc}`} startOffset="50%" textAnchor="middle">
          {name.toUpperCase()}
        </textPath>
      </text>
    </svg>
  );
}

export default BookGlobe;
