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
import type { Country, WorldTopology } from '../../data/types';
import ZoomButtons from '../../map/ZoomButtons';
import { motionEnabled, useMotion } from '../../settings/motion';
import { useBoxSize } from '../../ui/useBoxSize';
import { drawPlain } from './globe/drawPlain';
import { globeLand } from './globe/globeLand';
import { drawMarks, globePlaces, pickPlace } from './globe/marks';
import { GlobeRenderer } from './globe/renderer';
import type { GlobePaint } from './globe/useGlobePaint';
import {
  clamp,
  clampZoom,
  dragged,
  GLOBE_SHARE,
  globeSize,
  projectionOf,
  shift,
  viewsBetween,
  WHOLE_GLOBE,
  type GlobeView,
} from './globeView';

/** How long the globe takes to turn to a region or a country, and to a button's zoom. */
const TURN_MS = 900;
const ZOOM_MS = 250;
const ZOOM_STEP = 1.6;
/** A press that moves less than this is a tap, px. */
const TAP_PX = 6;
/** Until it is touched the globe turns by itself, in degrees a second. */
const IDLE_SPEED = 4;
/** A flick goes on turning: how much of its speed is left after a 60th of a second. */
const FLICK_KEPT = 0.95;
/** A finger that has rested this long before it lets go doesn't flick, ms. */
const FLICK_REST_MS = 60;
/** The globe is started again this often after the browser took it away in sight, then drawn plainly. */
const RESTARTS = 2;
/** A country turned to is this wide, in radians on screen, but never closer than this zoom. */
const COUNTRY_WIDTH = 0.2;
const COUNTRY_ZOOM = 6;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export interface ProgressGlobeHandle {
  turnTo: (view: GlobeView) => void;
  /** Turns to a country, close enough to see it, and brings the globe on screen. */
  turnToCountry: (id: string) => void;
}

interface ProgressGlobeProps {
  world: WorldTopology;
  countries: readonly Country[];
  /** How it looks (`useGlobePaint`); null until that is painted. */
  paint: GlobePaint | null;
  plain: boolean;
  /** WebGL failed: the globe is to be drawn plainly. */
  onFailed: () => void;
  /** The browser took the globe's pictures away: all of them are needed again. */
  onLost: () => void;
  /** Counts how often that was. */
  attempt: number;
  /** Discovered countries show their capitals. */
  capitals: boolean;
  /** The country outlined. */
  picked: string | null;
  /** A country tapped, or null for the sea and the like. */
  onPick: (id: string | null) => void;
  ref?: Ref<ProgressGlobeHandle>;
}

/** What is going on with the globe, outside React: it changes every frame. */
interface Motion {
  view: GlobeView;
  hatchAt: [number, number];
  glide: { at: (t: number) => GlobeView; start: number; ms: number } | null;
  /** Px a ms; `held` until the finger lets go. */
  flick: { x: number; y: number; held: boolean; at: number } | null;
  hovered: string | null;
  /** Where the mouse is, while it is over the globe and nothing is pressed. */
  mouse: [number, number] | null;
  /** Something changed: it has to be drawn. */
  stale: boolean;
}

/**
 * The player's globe (ADR 0059): countries in colours or flags, drawn with WebGL, with the names
 * and dots on a canvas over it. It turns slowly until it is touched; dragging turns it, and the
 * wheel, a pinch and the buttons bring its middle closer while it stays a whole globe. Only the
 * globe itself takes drags, so a phone scrolls past at its sides. Nothing is drawn while nothing
 * changes. The region list says the same in words, so the picture is hidden from screen readers.
 */
function ProgressGlobe(props: ProgressGlobeProps) {
  const { world, countries, paint, plain, onFailed, onLost, attempt } = props;
  const { capitals, picked, onPick, ref } = props;
  const boxRef = useRef<HTMLDivElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);
  const plainRef = useRef<HTMLCanvasElement>(null);
  const marksRef = useRef<HTMLCanvasElement>(null);
  const discRef = useRef<HTMLDivElement>(null);
  const renderer = useRef<GlobeRenderer | null>(null);
  const size = useBoxSize(boxRef);
  const [touched, setTouched] = useState(false);
  const { enabled } = useMotion();

  const land = useMemo(() => globeLand(world), [world]);
  const places = useMemo(() => globePlaces(land, countries), [land, countries]);
  const now = useRef<Motion>({
    view: WHOLE_GLOBE,
    hatchAt: [0, 0],
    glide: null,
    flick: null,
    hovered: null,
    mouse: null,
    stale: true,
  });

  const box = useMemo(() => globeSize(size?.width ?? 0, size?.height ?? 0), [size]);
  const pxPerRadian = (zoom: number) => Math.max(1, box.radius * zoom);

  /** Everything the frames need, as of the last render. */
  const latest = useRef({ props, box, land, places, touched });
  useLayoutEffect(() => {
    latest.current = { props, box, land, places, touched };
  });

  const setView = useCallback((view: GlobeView) => {
    const { radius } = latest.current.box;
    const [dx, dy] = shift(now.current.view, view, radius * view.zoom);
    const [x, y] = now.current.hatchAt;
    now.current.hatchAt = [x + dx, y + dy];
    now.current.view = view;
    now.current.stale = true;
  }, []);

  const draw = useCallback(() => {
    const { props: p, box: at, land: shapes, places: all } = latest.current;
    const marks = marksRef.current?.getContext('2d');
    if (!marks || !p.paint || at.radius <= 0) return;
    const { view, hatchAt, mouse } = now.current;
    const { colors, look, dotFlags } = p.paint;
    const projection = projectionOf(view, at);
    const density = Math.min(2, window.devicePixelRatio || 1);
    const [width, height] = [Math.round(at.width * density), Math.round(at.height * density)];
    const fit = (canvas: HTMLCanvasElement) => {
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
    };
    if (p.plain) {
      const c = plainRef.current?.getContext('2d');
      if (!c) return;
      fit(c.canvas);
      c.setTransform(density, 0, 0, density, 0, 0);
      drawPlain(c, p.world, view, projection, colors, look);
    } else {
      if (!renderer.current?.isReady) return;
      fit(renderer.current.canvas);
      renderer.current.draw(projection, colors, { density, hatchAt });
    }
    // Also when the globe turns under a mouse that is still.
    const hovered = mouse && pickPlace(all, shapes, mouse, projection, false);
    now.current.hovered = hovered?.id ?? null;
    fit(marks.canvas);
    marks.setTransform(density, 0, 0, density, 0, 0);
    const style = getComputedStyle(marks.canvas);
    drawMarks(marks, {
      places: all,
      projection,
      colors,
      look,
      dotFlags,
      capitals: p.capitals,
      picked: p.picked,
      hovered: hovered?.id ?? null,
      pointer: mouse ?? [0, 0],
      fonts: {
        text: style.getPropertyValue('--font-text'),
        letter: style.getPropertyValue('--font-letter'),
      },
    });
    boxRef.current?.setAttribute('data-drawn', '');
  }, []);

  /** Runs while something moves or waits to be drawn, and only while the globe is on screen. */
  const frame = useRef(0);
  const onScreen = useRef(true);
  const wake = useCallback(() => {
    if (frame.current !== 0 || !onScreen.current) return;
    let before: number | null = null;
    const step = (time: number) => {
      frame.current = 0;
      const m = now.current;
      const ms = before === null ? 16 : Math.min(60, time - before);
      before = time;
      const gl = renderer.current;
      if (gl?.isLoading) {
        gl.loadNext();
        if (!gl.isLoading) m.stale = true;
      }
      const { box: at, touched: held, props: p } = latest.current;
      const scale = Math.max(1, at.radius * m.view.zoom);
      if (m.glide) {
        const t = clamp((time - m.glide.start) / m.glide.ms, 0, 1);
        setView(m.glide.at(easeInOut(t)));
        if (t === 1) m.glide = null;
      } else if (m.flick && !m.flick.held) {
        setView(dragged(m.view, [m.flick.x * ms, m.flick.y * ms], scale));
        const kept = FLICK_KEPT ** (ms / 16.7);
        m.flick.x *= kept;
        m.flick.y *= kept;
        if (Math.hypot(m.flick.x, m.flick.y) < 0.003) m.flick = null;
      }
      const idle = !held && motionEnabled() && p.paint !== null && (p.plain || gl?.isReady);
      if (idle && !p.plain && !m.glide) {
        const [lon, lat] = m.view.centre;
        const turned = lon + (IDLE_SPEED * ms) / 1000;
        setView({ ...m.view, centre: [turned > 180 ? turned - 360 : turned, lat] });
      }
      if (m.stale) {
        m.stale = false;
        draw();
      }
      const moving = m.glide || (m.flick && !m.flick.held) || (idle && !p.plain);
      if ((moving || m.stale || gl?.isLoading) && onScreen.current) {
        frame.current = requestAnimationFrame(step);
      }
    };
    frame.current = requestAnimationFrame(step);
  }, [draw, setView]);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    [],
  );

  /** How often it was lost while the page was in sight: too large for this device, maybe. */
  const losses = useRef(0);
  useEffect(() => {
    if (plain || !holderRef.current) return;
    let made: GlobeRenderer;
    try {
      made = new GlobeRenderer();
    } catch {
      onFailed();
      return;
    }
    renderer.current = made;
    holderRef.current.append(made.canvas);
    // Phones take it away from a page in the background: start again once it is in sight.
    const again = () => {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', again);
      onLost();
    };
    const lost = () => {
      if (!document.hidden && ++losses.current > RESTARTS) {
        onFailed();
        return;
      }
      document.addEventListener('visibilitychange', again);
      again();
    };
    made.canvas.addEventListener('webglcontextlost', lost);
    return () => {
      made.canvas.removeEventListener('webglcontextlost', lost);
      document.removeEventListener('visibilitychange', again);
      renderer.current = null;
      made.remove();
    };
  }, [plain, onFailed, onLost, attempt]);

  // New pictures, each loaded once.
  const pictures = paint?.pictures ?? null;
  useEffect(() => {
    if (!pictures) return;
    renderer.current?.load(pictures);
    wake();
  }, [pictures, wake]);

  // Anything else that changes how it looks.
  useLayoutEffect(() => {
    now.current.stale = true;
    wake();
  }, [box, paint, picked, capitals, enabled, wake]);

  useEffect(() => {
    // Names drawn before their font was there.
    void document.fonts?.ready.then(() => {
      now.current.stale = true;
      wake();
    });
    const element = boxRef.current;
    if (!element || typeof IntersectionObserver !== 'function') return;
    const observer = new IntersectionObserver((entries) => {
      onScreen.current = entries.at(-1)!.isIntersecting;
      wake();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [wake]);

  const stop = useCallback(() => {
    setTouched(true);
    now.current.glide = null;
    now.current.flick = null;
  }, []);

  const glide = useCallback(
    (to: GlobeView, ms: number) => {
      stop();
      if (motionEnabled()) {
        now.current.glide = {
          at: viewsBetween(now.current.view, to),
          start: performance.now(),
          ms,
        };
      } else setView(to);
      wake();
    },
    [stop, setView, wake],
  );

  const turnToCountry = useCallback(
    (id: string) => {
      const place = places.find((one) => one.id === id);
      if (!place) return;
      const { at } = place.shape.main;
      const close = Math.min(COUNTRY_ZOOM, COUNTRY_WIDTH / place.shape.breadth);
      // One in sight isn't zoomed out.
      const zoom = clampZoom(Math.max(now.current.view.zoom, close));
      glide({ centre: [at[0], clamp(at[1], -70, 70)], zoom }, TURN_MS);
    },
    [glide, places],
  );

  useImperativeHandle(
    ref,
    () => ({
      turnTo: (view) => glide(view, TURN_MS),
      turnToCountry: (id) => {
        turnToCountry(id);
        const at = boxRef.current?.getBoundingClientRect();
        const inSight = at && at.top > -at.height / 2 && at.bottom < innerHeight + at.height / 2;
        if (inSight) return;
        // jsdom has no scrollIntoView.
        boxRef.current?.scrollIntoView?.({
          block: 'center',
          behavior: motionEnabled() ? 'smooth' : 'auto',
        });
      },
    }),
    [glide, turnToCountry],
  );

  // The wheel zooms, except out of the whole globe: then the page scrolls. Not React's
  // onWheel, which can't stop the page.
  useEffect(() => {
    const disc = discRef.current;
    if (!disc) return;
    const wheel = (event: WheelEvent) => {
      const { view } = now.current;
      if (event.deltaY === 0 || (event.deltaY > 0 && view.zoom <= 1)) return;
      event.preventDefault();
      stop();
      const px = event.deltaY * (event.deltaMode === 1 ? 20 : 1);
      setView({ ...view, zoom: clampZoom(view.zoom * 2 ** (-px / (event.ctrlKey ? 100 : 400))) });
      wake();
    };
    disc.addEventListener('wheel', wheel, { passive: false });
    return () => disc.removeEventListener('wheel', wheel);
  }, [stop, setView, wake]);

  // Fingers and mouse buttons down on the globe, where they were last.
  const pointers = useRef(new Map<number, [number, number]>());
  /** Where a press that is still a tap began. */
  const tap = useRef<[number, number] | null>(null);

  function placeOf(event: PointerEvent): [number, number] {
    const at = boxRef.current!.getBoundingClientRect();
    return [event.clientX - at.left, event.clientY - at.top];
  }

  /** The country meant at `[x, y]` px, if any. */
  function countryAt(at: [number, number], pointerType: string): string | null {
    const projection = projectionOf(now.current.view, box);
    return pickPlace(places, land, at, projection, pointerType !== 'mouse')?.id ?? null;
  }

  function handleDown(event: PointerEvent) {
    if (event.button !== 0) return;
    stop();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const at = placeOf(event);
    pointers.current.set(event.pointerId, at);
    tap.current = pointers.current.size === 1 ? at : null;
    hover(null);
  }

  function hover(mouse: [number, number] | null) {
    const m = now.current;
    m.mouse = mouse;
    // Over the sea there is nothing to draw.
    if (m.hovered === null && !(mouse && countryAt(mouse, 'mouse'))) return;
    m.stale = true;
    wake();
  }

  function handleMove(event: PointerEvent) {
    const at = placeOf(event);
    const before = pointers.current.get(event.pointerId);
    if (!before) {
      if (event.pointerType === 'mouse') hover(at);
      return;
    }
    if (tap.current) {
      if (Math.hypot(at[0] - tap.current[0], at[1] - tap.current[1]) < TAP_PX) return;
      tap.current = null;
    }
    const others = [...pointers.current].filter(([key]) => key !== event.pointerId);
    pointers.current.set(event.pointerId, at);
    let next = now.current.view;
    const other = others[0]?.[1];
    if (other) {
      const apart = (from: [number, number]) => Math.hypot(from[0] - other[0], from[1] - other[1]);
      next = { ...next, zoom: clampZoom((next.zoom * apart(at)) / Math.max(1, apart(before))) };
    }
    // Each of two fingers moves the globe by half: together they carry it.
    const fingers = others.length + 1;
    const by: [number, number] = [(at[0] - before[0]) / fingers, (at[1] - before[1]) / fingers];
    setView(dragged(next, by, pxPerRadian(next.zoom)));
    const { flick } = now.current;
    const ms = Math.max(4, event.timeStamp - (flick?.at ?? event.timeStamp - 16));
    now.current.flick =
      fingers === 1 ? { x: by[0] / ms, y: by[1] / ms, held: true, at: event.timeStamp } : null;
    wake();
  }

  function handleUp(event: PointerEvent) {
    if (!pointers.current.delete(event.pointerId)) return;
    if (event.type === 'pointerup' && tap.current) {
      const id = countryAt(placeOf(event), event.pointerType);
      onPick(id);
      if (id) turnToCountry(id);
    }
    tap.current = null;
    const { flick } = now.current;
    if (!flick) return;
    if (motionEnabled() && event.timeStamp - flick.at <= FLICK_REST_MS) flick.held = false;
    else now.current.flick = null;
    wake();
  }

  const zoomBy = (factor: number) => {
    const { view } = now.current;
    glide({ ...view, zoom: clampZoom(view.zoom * factor) }, ZOOM_MS);
  };

  return (
    <div ref={boxRef} className="progress-globe">
      <div ref={holderRef} className="progress-globe-layer" aria-hidden="true">
        {plain && <canvas ref={plainRef} />}
      </div>
      <div className="progress-globe-layer" aria-hidden="true">
        <canvas ref={marksRef} />
      </div>
      <div
        ref={discRef}
        className="progress-globe-disc"
        style={{ width: `${200 * GLOBE_SHARE}cqmin` }}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        onPointerLeave={() => hover(null)}
      />
      <p className="progress-globe-hint" data-gone={touched || undefined} aria-hidden="true">
        Drag to turn, tap a country
      </p>
      <ZoomButtons
        resetLabel="Show the whole globe"
        onZoomIn={() => zoomBy(ZOOM_STEP)}
        onZoomOut={() => zoomBy(1 / ZOOM_STEP)}
        onReset={() => {
          onPick(null);
          glide({ centre: [now.current.view.centre[0], 20], zoom: 1 }, TURN_MS);
        }}
      />
    </div>
  );
}

export default ProgressGlobe;
