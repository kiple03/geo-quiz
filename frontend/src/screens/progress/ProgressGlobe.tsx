import { geoOrthographic } from 'd3-geo';
import {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  type PointerEvent,
  type Ref,
} from 'react';
import type { GlobeMap } from '../../data/progress';
import type { Country, WorldTopology } from '../../data/types';
import { DOT_REACH, dotAt, dotLook, onGlobe } from '../../game/globe/dots';
import { letterSize, NAMES_FROM, namePlace, OCEAN_NAMES } from '../../game/globe/oceanNames';
import type { GlobePaint } from '../../game/globe/paintGlobe';
import { ticks, useGlobePrint, VIEW, type Print } from '../../game/globe/useGlobePrint';
import {
  globeShapes,
  graticulePath,
  landPath,
  RADIUS,
  SIZE,
  type Centre,
} from '../../game/start/globeDrawing';
import ZoomButtons from '../../map/ZoomButtons';
import { useNight } from '../../map/paper/paperColors';
import { motionEnabled } from '../../settings/motion';
import { useBoxSize } from '../../ui/useBoxSize';
import { fillStyles, paintFor } from './globePaint';
import { globePlaces } from './globePlaces';
import { clampZoom, dragged, shift, viewsBetween, WHOLE_GLOBE, type GlobeView } from './globeView';
import PencilPattern from './PencilPattern';

/** How long the globe takes to turn to a region or a country, and to a button's zoom. */
export const TURN_MS = 900;
const ZOOM_MS = 250;
const ZOOM_STEP = 1.6;
/** After the last turn of the wheel this long, the globe is at rest. */
const REST_MS = 180;
/** A press that moves less than this is a tap, px. */
const TAP_PX = 6;
/** From this zoom on, the globe at rest shows every bend of the coasts. */
const CLOSE_FROM = 1.5;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export interface ProgressGlobeHandle {
  /** Turns the globe to a view, and brings it on screen if it is off it and `show` is set. */
  turnTo: (view: GlobeView, options?: { show?: boolean }) => void;
  /** Turns to a country, close enough to see it. */
  turnToCountry: (id: string) => void;
}

interface ProgressGlobeProps {
  world: WorldTopology;
  countries: readonly Country[];
  map: GlobeMap;
  /** The country outlined. */
  picked: string | null;
  /** A country tapped, or null for the sea and the like. */
  onPick: (id: string | null) => void;
  ref?: Ref<ProgressGlobeHandle>;
}

/**
 * The player's globe (ADR 0057), printed like the paper map (ADR 0048): discovered countries in
 * their region's colour, spotted ones hatched. Dragging turns it; the wheel, a pinch and the
 * buttons zoom. Only the globe itself takes drags, so a phone scrolls past at its sides. While
 * it moves it is drawn less finely. The region list says the same in words, so the picture is
 * hidden from screen readers. Where there are no workers it is drawn plainly.
 */
function ProgressGlobe({ world, countries, map, picked, onPick, ref }: ProgressGlobeProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const globeRef = useRef<HTMLCanvasElement>(null);
  const coverRef = useRef<HTMLCanvasElement>(null);
  const discRef = useRef<HTMLDivElement>(null);
  const size = useBoxSize(boxRef);
  const side = size?.width ?? 0;
  const night = useNight();
  const id = useId();

  const places = useMemo(() => globePlaces(world, countries), [world, countries]);
  const styles = useMemo(() => fillStyles(map, countries), [map, countries]);

  const view = useRef<GlobeView>(WHOLE_GLOBE);
  const hatchAt = useRef<[number, number]>([0, 0]);
  const paint = useRef<Pick<GlobePaint, 'fills' | 'dots' | 'line'> | null>(null);
  const pickedNow = useRef(picked);
  const running = useRef<{ stop: () => void } | null>(null);
  const resting = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /** The globe's radius on screen, px. */
  const radiusAt = useCallback((zoom: number) => (side * RADIUS * zoom) / VIEW, [side]);

  /** What is drawn in SVG, to go with a globe facing `centre`. */
  const place = useCallback(
    ({ centre, zoom }: GlobeView) => {
      const svg = svgRef.current;
      if (!svg) return;
      const half = VIEW / 2 / zoom;
      const corner = SIZE / 2 - half;
      svg.setAttribute('viewBox', `${corner} ${corner} ${2 * half} ${2 * half}`);
      const unit = VIEW / Math.max(1, side) / zoom;
      svg.querySelector('[data-ticks]')?.setAttribute('d', ticks(unit));
      OCEAN_NAMES.forEach((name, i) => {
        const line = svg.querySelector(`[data-line="${i}"]`);
        const text = svg.querySelector(`[data-name="${i}"]`);
        if (!line || !text) return; // The globe is too small for names.
        const { d, opacity } = namePlace(name, centre);
        line.setAttribute('d', d);
        text.setAttribute('opacity', String(opacity));
        // Closer up the letters grow, but less than the sea they are on.
        text.setAttribute('font-size', String(letterSize(name.size, unit * zoom) / zoom ** 0.6));
      });
    },
    [side],
  );

  const { printed, print } = useGlobePrint(
    { layer: layerRef, globe: globeRef, cover: coverRef },
    ({ centre, zoom = 1 }: Print) => place({ centre, zoom }),
  );

  const drawPlain = useCallback(
    ({ centre, zoom }: GlobeView) => {
      const svg = svgRef.current;
      if (!svg) return;
      const shapes = globeShapes(world);
      const byId = (ids: readonly string[]) => shapes.filter((s) => ids.includes(String(s.id)));
      const set = (part: string, d: string) =>
        svg.querySelectorAll(`[data-part="${part}"]`).forEach((path) => path.setAttribute('d', d));
      set('graticule', graticulePath(centre));
      set('land', landPath(shapes, centre));
      styles.forEach(({ ids }, i) => set(`fill-${i}`, landPath(byId(ids), centre)));
      set('picked', pickedNow.current ? landPath(byId([pickedNow.current]), centre) : '');
      svg.querySelectorAll<SVGCircleElement>('[data-dot]').forEach((circle) => {
        const dot = places.places.get(circle.dataset.dot!)!;
        const { x, y, depth } = onGlobe(dot.at, centre);
        const { radius, opacity } = dotLook(dot, depth, radiusAt(zoom), zoom);
        circle.setAttribute('cx', String(SIZE / 2 + RADIUS * x));
        circle.setAttribute('cy', String(SIZE / 2 + RADIUS * y));
        circle.setAttribute('r', String((radius * VIEW) / Math.max(1, side) / zoom));
        circle.setAttribute('opacity', String(opacity));
      });
      place({ centre, zoom });
    },
    [world, styles, places, place, radiusAt, side],
  );

  /** Shows a view: less finely while `moving`. */
  const draw = useCallback(
    (next: GlobeView, moving: boolean) => {
      const [dx, dy] = shift(view.current, next, radiusAt(next.zoom));
      hatchAt.current = [hatchAt.current[0] + dx, hatchAt.current[1] + dy];
      view.current = next;
      const disc = discRef.current;
      if (disc) {
        const across = `${2 * radiusAt(next.zoom)}px`;
        disc.style.width = across;
        disc.style.height = across;
      }
      if (!printed) {
        drawPlain(next);
        return;
      }
      if (!paint.current) return;
      print({
        world,
        side,
        night,
        ...next,
        quick: moving,
        paint: {
          ...paint.current,
          picked: pickedNow.current ?? undefined,
          hatchAt: hatchAt.current,
          close: !moving && next.zoom >= CLOSE_FROM,
        },
      });
    },
    [printed, drawPlain, print, world, side, night, radiusAt],
  );

  // A new size, theme, map or country: the same view again, or on with the turn under way.
  useLayoutEffect(() => {
    pickedNow.current = picked;
    if (layerRef.current) paint.current = paintFor(layerRef.current, styles, places);
    draw(view.current, running.current !== null);
  }, [draw, styles, places, picked, night]);
  // A turn under way goes on with the newest `draw`.
  const latestDraw = useRef(draw);
  useLayoutEffect(() => {
    latestDraw.current = draw;
  });

  const stop = () => {
    running.current?.stop();
    running.current = null;
    clearTimeout(resting.current);
  };
  useEffect(() => stop, []);

  const glide = useCallback((to: GlobeView, ms: number) => {
    stop();
    if (!motionEnabled()) {
      latestDraw.current(to, false);
      return;
    }
    const between = viewsBetween(view.current, to);
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / ms));
      if (t === 1) running.current = null;
      latestDraw.current(between(easeInOut(t)), t < 1);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    running.current = { stop: () => cancelAnimationFrame(frame) };
    frame = requestAnimationFrame(step);
  }, []);

  const zoomBy = (factor: number) =>
    glide({ ...view.current, zoom: clampZoom(view.current.zoom * factor) }, ZOOM_MS);

  useImperativeHandle(ref, () => {
    const turnTo: ProgressGlobeHandle['turnTo'] = (to, { show = false } = {}) => {
      glide(to, TURN_MS);
      const box = boxRef.current?.getBoundingClientRect();
      const inSight = box && box.top > -box.height / 2 && box.bottom < innerHeight + box.height / 2;
      if (show && !inSight) {
        // jsdom has no scrollIntoView.
        boxRef.current?.scrollIntoView?.({
          block: 'center',
          behavior: motionEnabled() ? 'smooth' : 'auto',
        });
      }
    };
    return {
      turnTo,
      turnToCountry: (country) => {
        const at = places.places.get(country);
        if (!at) return;
        // A country fills about a fifth of the globe's radius; one in sight isn't zoomed out.
        const zoom = clampZoom(Math.max(view.current.zoom, Math.min(6, 0.2 / at.breadth)));
        turnTo({ centre: at.at, zoom }, { show: true });
      },
    };
  }, [glide, places]);

  // The wheel zooms, except out of the whole globe: then the page scrolls. Not React's
  // onWheel, which can't stop the page.
  useEffect(() => {
    const disc = discRef.current;
    if (!disc) return;
    const wheel = (event: WheelEvent) => {
      const { zoom } = view.current;
      if (event.deltaY === 0 || (event.deltaY > 0 && zoom <= 1)) return;
      event.preventDefault();
      stop();
      const px = event.deltaY * (event.deltaMode === 1 ? 20 : 1);
      const next = clampZoom(zoom * 2 ** (-px / (event.ctrlKey ? 100 : 400)));
      latestDraw.current({ ...view.current, zoom: next }, true);
      resting.current = setTimeout(() => latestDraw.current(view.current, false), REST_MS);
    };
    disc.addEventListener('wheel', wheel, { passive: false });
    return () => disc.removeEventListener('wheel', wheel);
  }, []);

  // Fingers and mouse buttons down on the globe, where they were last.
  const pointers = useRef(new Map<number, [number, number]>());
  /** Where a press that is still a tap began. */
  const tap = useRef<[number, number] | null>(null);

  function handleDown(event: PointerEvent) {
    if (event.button !== 0) return;
    stop();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointers.current.set(event.pointerId, [event.clientX, event.clientY]);
    tap.current = pointers.current.size === 1 ? [event.clientX, event.clientY] : null;
  }

  function handleMove(event: PointerEvent) {
    const before = pointers.current.get(event.pointerId);
    if (!before) return;
    const now: [number, number] = [event.clientX, event.clientY];
    if (tap.current) {
      const moved = Math.hypot(now[0] - tap.current[0], now[1] - tap.current[1]);
      if (moved < TAP_PX) return;
      tap.current = null;
    }
    const others = [...pointers.current].filter(([key]) => key !== event.pointerId);
    pointers.current.set(event.pointerId, now);
    let next = view.current;
    const other = others[0]?.[1];
    if (other) {
      const apart = (at: [number, number]) => Math.hypot(at[0] - other[0], at[1] - other[1]);
      next = { ...next, zoom: clampZoom((next.zoom * apart(now)) / Math.max(1, apart(before))) };
    }
    // Each of two fingers moves the globe by half: together they carry it.
    const fingers = others.length + 1;
    const by: [number, number] = [(now[0] - before[0]) / fingers, (now[1] - before[1]) / fingers];
    draw(dragged(next, by, radiusAt(next.zoom)), true);
  }

  function handleUp(event: PointerEvent) {
    if (!pointers.current.delete(event.pointerId)) return;
    if (event.type === 'pointerup' && tap.current) pickAt(event);
    if (pointers.current.size === 0) draw(view.current, false);
    tap.current = null;
  }

  function pickAt(event: PointerEvent) {
    const box = boxRef.current!.getBoundingClientRect();
    const at: [number, number] = [
      event.clientX - box.left - box.width / 2,
      event.clientY - box.top - box.height / 2,
    ];
    const { centre, zoom } = view.current;
    const pxPerRadian = radiusAt(zoom);
    const small = [...places.places.values()].filter((p) => p.small);
    const reach = event.pointerType === 'mouse' ? DOT_REACH.mouse : DOT_REACH.touch;
    const dot = dotAt(small, at, { centre, pxPerRadian, zoom }, reach);
    if (dot) {
      onPick(dot.id);
      return;
    }
    const lonLat = geoOrthographic()
      .rotate([-centre[0], -centre[1]])
      .scale(pxPerRadian)
      .translate([0, 0])
      .invert?.(at);
    onPick((lonLat && places.countryAt(lonLat as Centre)) ?? null);
  }

  const unit = VIEW / Math.max(1, side);
  return (
    <div ref={boxRef} className="progress-globe">
      <div ref={layerRef} className="progress-globe-layers" aria-hidden="true">
        {printed && <canvas ref={globeRef} />}
        <svg ref={svgRef} viewBox={`${SIZE / 2 - VIEW / 2} ${SIZE / 2 - VIEW / 2} ${VIEW} ${VIEW}`}>
          {!printed && (
            <>
              <defs>
                <PencilPattern id={`${id}-pencil`} scale={unit} />
              </defs>
              <circle className="progress-globe-sea" cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} />
              <path className="progress-globe-graticule" data-part="graticule" />
              <path className="progress-globe-land" data-part="land" />
              {styles.map(({ className, tint, hatched, ids }, i) => (
                <g
                  key={i}
                  className={className}
                  style={tint ? { ['--found-region' as string]: `var(--tint-${tint})` } : undefined}
                >
                  <path className="found-shape" data-part={`fill-${i}`} />
                  {hatched && <path data-part={`fill-${i}`} fill={`url(#${id}-pencil)`} />}
                  {ids
                    .filter((country) => places.places.get(country)?.small)
                    .map((country) => (
                      <circle key={country} className="found-shape" data-dot={country} />
                    ))}
                </g>
              ))}
              <path className="progress-globe-picked" data-part="picked" />
            </>
          )}
          {side >= NAMES_FROM &&
            OCEAN_NAMES.map(({ text }, i) => (
              <g key={i}>
                <path id={`${id}-line-${i}`} data-line={i} fill="none" />
                <text data-name={i} className="progress-globe-name">
                  <textPath href={`#${id}-line-${i}`} startOffset="50%" textAnchor="middle">
                    {text}
                  </textPath>
                </text>
              </g>
            ))}
          <circle className="progress-globe-rim" cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} />
          <path className="progress-globe-ticks" data-ticks />
        </svg>
        {printed && <canvas ref={coverRef} />}
      </div>
      <div className="progress-globe-hold">
        <div
          ref={discRef}
          className="progress-globe-disc"
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleUp}
        />
      </div>
      <ZoomButtons
        resetLabel="Show the whole globe"
        onZoomIn={() => zoomBy(ZOOM_STEP)}
        onZoomOut={() => zoomBy(1 / ZOOM_STEP)}
        onReset={() => glide(WHOLE_GLOBE, TURN_MS)}
      />
    </div>
  );
}

export default ProgressGlobe;
