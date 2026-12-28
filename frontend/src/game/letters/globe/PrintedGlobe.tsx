import { geoInterpolate } from 'd3-geo';
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type Ref,
} from 'react';
import type { Country, WorldTopology } from '../../../data/types';
import { useNight } from '../../../map/paper/paperColors';
import { globeLand } from '../../../screens/progress/globe/globeLand';
import { motionEnabled } from '../../../settings/motion';
import { OCEAN_NAMES } from '../../globe/oceanNames';
import { BallRenderer, canDrawBall, giveUpBall, sheetWidth, type Ring } from './ballRenderer';
import { drawPlainBall } from './plainBall';
import { LABEL_SIZE, type Mark, type NameLabel, type SheetColors } from './sheet';
import type { SheetJob, SheetPieces } from './sheetWorker';
import './PrintedGlobe.css';

export interface PrintedGlobeHandle {
  /** Turns to a country. */
  turnTo: (id: string) => void;
}

interface PrintedGlobeProps {
  world: WorldTopology;
  countries: ReadonlyMap<string, Country>;
  /** The countries on it, each in its letter's colour, or without one: missed. */
  marks: readonly { id: string; ink?: string }[];
  /** The country with a ring round it. */
  ringed: string | null;
  /** The oceans' names: only a large globe has them. */
  names: boolean;
  ref?: Ref<PrintedGlobeHandle>;
}

const TURN_MS = 950;
/** How long it rests before it turns by itself: after a drag, and after a turn to a country. */
const REST_MS = 2500;
const REST_AFTER_TURN_MS = 3200;
/** Degrees a ms, and the parallel it goes back to. */
const IDLE_SPEED = 0.0045;
const IDLE_LAT = 14;
const MAX_LAT = 75;
/** Degrees a drag over the whole ball turns it. */
const DRAG_DEGREES = 115;
/** The browser may take the globe away; it is made again this often. */
const RESTARTS = 2;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

type Centre = [number, number];

/** What goes on outside React: it changes every frame. */
interface Turning {
  centre: Centre;
  glide: { at: (t: number) => Centre; start: number } | null;
  /** Turns by itself from then on. */
  restUntil: number;
  drag: { x: number; y: number; from: Centre } | null;
  last: number;
  stale: boolean;
}

/**
 * The globe a letter is played on (ADR 0077): one printed ball, the countries found on it in the
 * letter's colour. It turns slowly, and can be dragged. Decoration: the names beside it say the same.
 */
function PrintedGlobe({ world, countries, marks, ringed, names, ref }: PrintedGlobeProps) {
  const holderRef = useRef<HTMLDivElement>(null);
  const plainRef = useRef<HTMLCanvasElement>(null);
  const night = useNight();
  const [plain, setPlain] = useState(() => !canDrawBall());
  const [attempt, setAttempt] = useState(0);
  const worker = useRef<Worker | null>(null);
  const renderer = useRef<BallRenderer | null>(null);
  /** The look of the map last printed, by the worker that is there now. */
  const printed = useRef('');
  const turning = useRef<Turning>({
    centre: [15, 18],
    glide: null,
    restUntil: 0,
    drag: null,
    last: 0,
    stale: true,
  });

  const shapes = useMemo(() => globeLand(world).shapes, [world]);
  const placeOf = useCallback(
    (id: string): Centre => {
      const at = shapes.get(id)?.main.at;
      const [lat, lon] = countries.get(id)?.latlng ?? [0, 0];
      return at ?? [lon, lat];
    },
    [shapes, countries],
  );
  const placed = useMemo<Mark[]>(
    () => marks.map((mark) => ({ ...mark, at: placeOf(mark.id) })),
    [marks, placeOf],
  );
  const ring = useMemo<Ring | null>(() => {
    if (ringed === null) return null;
    const breadth = shapes.get(ringed)?.breadth ?? 0;
    return { at: placeOf(ringed), radius: Math.max(0.07, Math.min(0.32, breadth * 0.72)) };
  }, [ringed, shapes, placeOf]);

  /** For the frames, as of the last render. */
  const latest = useRef({ ring, placed, night, world, colors: null as SheetColors | null });
  useLayoutEffect(() => {
    const colors = holderRef.current && readColors(holderRef.current);
    latest.current = { ring, placed, night, world, colors };
    turning.current.stale = true;
  }, [ring, placed, night, world]);

  useImperativeHandle(ref, () => ({
    turnTo(id) {
      const now = turning.current;
      const [lon, lat] = placeOf(id);
      const to: Centre = [lon, lat * 0.85];
      now.drag = null;
      now.stale = true;
      if (motionEnabled() && !plain) {
        now.glide = { at: geoInterpolate(now.centre, to), start: performance.now() };
      } else {
        now.centre = to;
        now.restUntil = performance.now() + REST_AFTER_TURN_MS;
      }
    },
  }));

  // The worker that prints the map, and the ball it goes round.
  useEffect(() => {
    if (plain) return;
    const fail = () => {
      giveUpBall();
      setPlain(true);
    };
    let ball: BallRenderer;
    try {
      ball = new BallRenderer();
    } catch {
      // Not in the effect itself: the page is drawn again.
      queueMicrotask(fail);
      return;
    }
    ball.canvas.addEventListener('webglcontextlost', () => {
      if (renderer.current !== ball) return;
      if (attempt < RESTARTS) setAttempt(attempt + 1);
      else fail();
    });
    holderRef.current?.append(ball.canvas);
    renderer.current = ball;
    const started = new Worker(new URL('./sheetWorker.ts', import.meta.url), { type: 'module' });
    started.onmessage = ({ data }: MessageEvent<SheetPieces>) => {
      ball.load(data);
      turning.current.stale = true;
    };
    started.onerror = fail;
    worker.current = started;
    printed.current = '';
    return () => {
      started.terminate();
      worker.current = null;
      renderer.current = null;
      ball.remove();
    };
  }, [plain, attempt]);

  // What is on it: after the effect above, so that a new worker gets the whole map.
  useEffect(() => {
    const painter = worker.current;
    const { colors } = latest.current;
    if (!painter || !colors) return;
    const look = `${night} ${names}`;
    const job: SheetJob = { marks: placed };
    if (printed.current === '') job.first = { world, width: sheetWidth() };
    const labels = printed.current === look || !names ? [] : drawLabels(colors.lettering);
    if (printed.current !== look) job.whole = { colors, labels };
    printed.current = look;
    painter.postMessage(job, { transfer: labels.map(({ image }) => image) });
  }, [placed, night, names, world, plain, attempt]);

  // The frames, while the globe is on screen.
  useEffect(() => {
    const holder = holderRef.current;
    if (!holder) return;
    let frame = 0;
    const draw = (time: number) => {
      frame = requestAnimationFrame(draw);
      const now = turning.current;
      const past = Math.min(60, time - now.last);
      now.last = time;
      if (now.glide) {
        const t = Math.min(1, Math.max(0, (time - now.glide.start) / TURN_MS));
        now.centre = now.glide.at(ease(t));
        if (t === 1) {
          now.glide = null;
          now.restUntil = time + REST_AFTER_TURN_MS;
        }
        now.stale = true;
      } else if (!plain && !now.drag && time > now.restUntil && motionEnabled()) {
        const [lon, lat] = now.centre;
        now.centre = [lon + past * IDLE_SPEED, lat + (IDLE_LAT - lat) * past * 0.0003];
        now.stale = true;
      }
      if (!now.stale) return;
      const { colors, ...rest } = latest.current;
      if (!colors) return;
      if (plain) {
        if (plainRef.current) {
          drawPlainBall(plainRef.current, rest.world, now.centre, { colors, marks: rest.placed });
        }
      } else {
        const red = (colors.red.match(/[\d.]+/g) ?? []).slice(0, 3).map((part) => +part / 255);
        renderer.current?.draw(now.centre, { ring: rest.ring, red, night: rest.night });
      }
      now.stale = false;
    };
    const start = () => {
      cancelAnimationFrame(frame);
      turning.current.stale = true;
      frame = requestAnimationFrame(draw);
    };
    // jsdom has neither.
    if (typeof IntersectionObserver !== 'function' || typeof ResizeObserver !== 'function') return;
    const onScreen = new IntersectionObserver(([{ isIntersecting }]) => {
      if (isIntersecting) start();
      else cancelAnimationFrame(frame);
    });
    onScreen.observe(holder);
    const resized = new ResizeObserver(() => (turning.current.stale = true));
    resized.observe(holder);
    return () => {
      cancelAnimationFrame(frame);
      onScreen.disconnect();
      resized.disconnect();
    };
  }, [plain, attempt]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // The focus stays in the field, or a phone's keyboard would close.
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const now = turning.current;
    now.glide = null;
    now.drag = { x: event.clientX, y: event.clientY, from: now.centre };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const now = turning.current;
    if (!now.drag) return;
    const perPx = DRAG_DEGREES / event.currentTarget.clientWidth;
    const { x, y, from } = now.drag;
    now.centre = [
      from[0] - (event.clientX - x) * perPx,
      Math.max(-MAX_LAT, Math.min(MAX_LAT, from[1] + (event.clientY - y) * perPx)),
    ];
    now.stale = true;
  };
  const onPointerUp = () => {
    turning.current.drag = null;
    turning.current.restUntil = performance.now() + REST_MS;
  };

  return (
    <div
      ref={holderRef}
      className="printed-globe"
      aria-hidden="true"
      onPointerDown={onPointerDown}
      onMouseDown={(event) => event.preventDefault()}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {plain && <canvas ref={plainRef} />}
    </div>
  );
}

/** The colour tokens as a canvas takes them. */
function readColors(holder: HTMLElement): SheetColors {
  const probe = document.createElement('i');
  holder.append(probe);
  const read = (token: string) => {
    probe.style.color = `var(${token})`;
    return getComputedStyle(probe).color;
  };
  const colors: SheetColors = {
    sea: read('--map-globe'),
    land: read('--ball-land'),
    coast: read('--map-coast'),
    lettering: read('--map-lettering'),
    seaGlow: read('--map-sea-glow'),
    landGlow: read('--map-land-glow'),
    red: read('--ball-red'),
  };
  probe.remove();
  return colors;
}

/** The oceans' names, drawn here: a worker doesn't have the page's letters. */
function drawLabels(color: string): NameLabel[] {
  const { width, height } = LABEL_SIZE;
  return OCEAN_NAMES.map(({ text, at, size }) => {
    const canvas = new OffscreenCanvas(width, height);
    const c = canvas.getContext('2d')!;
    c.font = `italic 500 ${34 * size}px "Roboto Serif Variable", Georgia, serif`;
    c.letterSpacing = '9px';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.globalAlpha = 0.85;
    c.fillText(text, width / 2, height / 2);
    return { image: canvas.transferToImageBitmap(), at };
  });
}

export default PrintedGlobe;
