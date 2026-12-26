import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import type { JourneyPicture, Voyage, VoyageArrival, VoyageDay } from '../../data/voyage';
import { motionEnabled } from '../../settings/motion';
import './Journey.css';
import { missedEdges } from './missedEdges';
import mistUrl from './mist.webp';
import { walk } from './rides';
import { unknownBehind } from './storm/dangers';
import Storm, { Falling } from './storm/Storm';
import { WAVE_MS, onWaves } from './storm/swell';
import Traveller from './Traveller';

/** `waiting` before the round, `sailing` to today's country, `arrived` after. */
export type JourneyPhase = 'waiting' | 'sailing' | 'arrived';

const SAIL_MS = 6500;
/** Starts and stops gently (the same curve as t²(3 - 2t)). */
const GENTLE = 'cubic-bezier(0.3333, 0, 0.6667, 1)';
/** Half the rough edge's width: it wavers round the place it stands for. */
const EDGE_HALF = 300;
/** The mist rolls in this far before the end of today's country. */
const MIST = 400;
/** Closer to where it rests than this (screen px), the journey is at rest. */
const AT_REST = 30;

interface JourneyProps {
  voyage: Voyage;
  /** Today's country, known once the round is finished. */
  arrival: VoyageArrival | null;
  phase: JourneyPhase;
  onArrived: () => void;
  /** A Sunday's danger is leaving: light comes from the left. */
  onLight?: () => void;
}

const px = (properties: Record<string, number>) => properties as CSSProperties;

/**
 * The journey so far, a long painting to slide along. It is made of plain pictures in a box
 * that scrolls, and sailing on moves whole layers with the Web Animations API, so nothing is
 * drawn by script and a phone keeps it smooth.
 */
function Journey({ voyage, arrival, phase, onArrived, onLight }: JourneyProps) {
  const viewRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const inkRef = useRef<HTMLDivElement>(null);
  const days = arrival && phase === 'arrived' ? [...voyage.days, arrival.day] : voyage.days;

  useKeptPlace(viewRef, phase === 'arrived' ? arrival : null);
  const shown = useDayInView(viewRef, days, phase);
  const drag = useMouseDrag(viewRef, phase !== 'sailing');

  useSailing(phase === 'sailing' ? arrival : null, voyage, onArrived, onLight, {
    view: viewRef,
    strip: stripRef,
    paper: paperRef,
    ink: inkRef,
  });

  const { boat, ship } = arrival && phase === 'arrived' ? arrival : voyage;
  const danger = phase === 'arrived' ? null : voyage.danger;
  return (
    <div className="journey">
      <div
        ref={viewRef}
        className={`journey-view journey-view--${phase}`}
        role="region"
        aria-label="The journey so far"
        tabIndex={0}
        {...drag}
      >
        <div
          ref={stripRef}
          className={`journey-strip${phase === 'waiting' ? ' journey-strip--waiting' : ''}`}
          style={px(
            phase === 'waiting' || !arrival
              ? { '--edge': voyage.edge, '--boat': voyage.boat }
              : { '--end': arrival.end, '--middle': arrival.view ?? arrival.boat + 200 },
          )}
        >
          {voyage.days.map((day) => (
            <Piece key={day.date} view={viewRef} picture={day.picture} alt={altOf(day)} />
          ))}
          {arrival && (
            <Piece
              view={viewRef}
              picture={arrival.day.picture}
              alt={phase === 'arrived' ? altOf(arrival.day) : ''}
              now
            />
          )}
          {voyage.days.map(
            (day, i) =>
              day.missed &&
              day.ink && (
                <Piece
                  key={day.date}
                  view={viewRef}
                  picture={day.ink}
                  className={missedEdges(voyage.days, i)}
                />
              ),
          )}
          {arrival?.day.ink && phase !== 'arrived' && !danger && (
            <Cover ref={inkRef} edge={voyage.edge}>
              <img
                className="journey-piece"
                src={arrival.day.ink.url}
                alt=""
                draggable={false}
                style={px({
                  '--from': arrival.day.ink.from - (voyage.edge - EDGE_HALF),
                  '--width': arrival.day.ink.width,
                })}
              />
            </Cover>
          )}
          {arrival && phase !== 'waiting' && (
            <img
              className="journey-mist"
              src={mistUrl}
              alt=""
              draggable={false}
              style={px({ '--from': arrival.end - MIST })}
            />
          )}
          {phase !== 'arrived' && !danger && (
            <Cover ref={paperRef} edge={voyage.edge}>
              <div className="journey-paper" />
            </Cover>
          )}
          {phase === 'waiting' && (
            <p className="journey-unknown" style={px({ '--from': voyage.edge })}>
              {!danger && <span aria-hidden="true">?</span>}
              <span className="visually-hidden">
                {danger ? unknownBehind(danger.kind) : 'Today’s country, still unknown'}
              </span>
            </p>
          )}
          {ship !== null && <Traveller ride="boat" at={ship} part="ship" />}
          <Traveller ride={voyage.ride} at={boat} />
          {danger && <Storm voyage={voyage} danger={danger} />}
        </div>
      </div>
      {danger && (
        <div className="storm-page">
          <Falling kind={danger.kind} on="painting" />
        </div>
      )}
      <p className={`journey-day${shown ? ' journey-day--shown' : ''}`} aria-hidden="true">
        {shown && (
          <>
            {shown.name} <span>{shortDate(shown.date)}</span>
          </>
        )}
      </p>
    </div>
  );
}

const shortDate = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(date),
  );

const altOf = (day: VoyageDay) =>
  `${day.name}, ${shortDate(day.date)}${day.missed ? ', missed' : ''}`;

/** A piece of the painting, loaded when the player comes near it. */
function Piece({
  view,
  picture,
  alt = '',
  className = '',
  now = false,
}: {
  view: RefObject<HTMLDivElement | null>;
  picture: JourneyPicture;
  alt?: string;
  className?: string;
  now?: boolean;
}) {
  const ref = useRef<HTMLImageElement>(null);
  const [near, setNear] = useState(now || typeof IntersectionObserver === 'undefined');
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (near || !ref.current) return;
    // Half a screen ahead on each side.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { root: view.current, rootMargin: '0px 50%' },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [near, view]);
  return (
    <img
      ref={ref}
      className={`journey-piece ${className}${loaded || now ? '' : ' journey-piece--waiting'}`}
      src={near ? picture.url : undefined}
      alt={alt}
      draggable={false}
      onLoad={() => setLoaded(true)}
      style={px({ '--from': picture.from, '--width': picture.width })}
    />
  );
}

/** What lies over today's country, up to a rough edge. Moved with its content held still. */
function Cover({
  ref,
  edge,
  children,
}: {
  ref: RefObject<HTMLDivElement | null>;
  edge: number;
  children: ReactNode;
}) {
  return (
    <div ref={ref} className="journey-cover" style={px({ '--from': edge - EDGE_HALF })}>
      <div className="journey-cover-content">{children}</div>
    </div>
  );
}

/** Where it rests before the round: the end of `.journey-strip--waiting`, worked out as there. */
function waitingRest(view: HTMLElement, { edge, boat }: Voyage): number {
  const unit = view.clientHeight / 800;
  const width = view.clientWidth;
  return window.matchMedia?.('(min-width: 700px)').matches
    ? boat * unit - width / 2
    : edge * unit + Math.max(215 * unit, 0.3 * width) - width;
}

/**
 * Where the journey rests: at its end before the round. After it the landmark is in the middle,
 * or the end is in view, which has the whole country in the middle on a wide screen.
 */
function restOf(view: HTMLElement, width: number, arrival: VoyageArrival | null): number {
  const end = Math.max(0, width - view.clientWidth);
  if (!arrival) return end;
  const landmark = ((arrival.view ?? arrival.boat + 390) / 800) * view.clientHeight;
  return Math.min(end, Math.max(0, landmark - view.clientWidth / 2));
}

/** Opens where the journey rests, and stays at the same place when the box changes size. */
function useKeptPlace(
  viewRef: RefObject<HTMLDivElement | null>,
  /** Null until the boat is there. */
  arrival: VoyageArrival | null,
) {
  const arrivalRef = useRef(arrival);
  useLayoutEffect(() => {
    arrivalRef.current = arrival;
  });
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const rest = () => restOf(view, view.scrollWidth, arrivalRef.current);
    view.scrollLeft = rest();
    if (typeof ResizeObserver === 'undefined') return;
    let height = view.clientHeight;
    let width = view.clientWidth;
    let middle = view.scrollLeft + width / 2;
    let atRest = true;
    const note = () => {
      // A resize scrolls too: only a scroll at the known size is the player's.
      if (view.clientHeight !== height || view.clientWidth !== width) return;
      middle = view.scrollLeft + width / 2;
      atRest = Math.abs(view.scrollLeft - rest()) <= AT_REST;
    };
    const observer = new ResizeObserver(() => {
      if (view.clientHeight === height && view.clientWidth === width) return;
      middle *= view.clientHeight / height;
      height = view.clientHeight;
      width = view.clientWidth;
      view.scrollLeft = atRest ? rest() : middle - width / 2;
    });
    view.addEventListener('scroll', note, { passive: true });
    observer.observe(view);
    return () => {
      view.removeEventListener('scroll', note);
      observer.disconnect();
    };
  }, [viewRef]);
}

/** The day in the middle of the view; null at rest beside today's paper, and while sailing. */
function useDayInView(
  viewRef: RefObject<HTMLDivElement | null>,
  days: readonly VoyageDay[],
  phase: JourneyPhase,
): VoyageDay | null {
  const [index, setIndex] = useState(-1);
  const find = useCallback(() => {
    const view = viewRef.current;
    if (!view || view.clientHeight === 0) return -1;
    const atEnd = view.scrollLeft >= view.scrollWidth - view.clientWidth - AT_REST;
    if (atEnd) return phase === 'arrived' ? days.length - 1 : -1;
    const middle = ((view.scrollLeft + view.clientWidth / 2) / view.clientHeight) * 800;
    return days.findLastIndex((day) => middle >= day.from);
  }, [viewRef, days, phase]);
  useEffect(() => {
    const view = viewRef.current;
    if (!view || phase === 'sailing') return;
    const update = () => setIndex(find());
    const first = requestAnimationFrame(update);
    view.addEventListener('scroll', update, { passive: true });
    return () => {
      cancelAnimationFrame(first);
      view.removeEventListener('scroll', update);
    };
  }, [viewRef, find, phase]);
  return phase === 'sailing' ? null : (days[index] ?? null);
}

/** A mouse can take hold of the journey; a finger scrolls it anyway. */
function useMouseDrag(viewRef: RefObject<HTMLDivElement | null>, enabled: boolean) {
  const x = useRef<number | null>(null);
  const end = () => {
    x.current = null;
    viewRef.current?.removeAttribute('data-dragging');
  };
  return {
    onPointerDown: (event: PointerEvent) => {
      if (!enabled || event.pointerType !== 'mouse' || event.button !== 0) return;
      x.current = event.clientX;
      viewRef.current?.setPointerCapture(event.pointerId);
      viewRef.current?.setAttribute('data-dragging', '');
    },
    onPointerMove: (event: PointerEvent) => {
      if (x.current === null || !viewRef.current) return;
      viewRef.current.scrollLeft -= event.clientX - x.current;
      x.current = event.clientX;
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}

type Layers = Record<'view' | 'strip' | 'paper' | 'ink', RefObject<HTMLDivElement | null>>;

/**
 * Sails to today's country: the boat and the view move on while the paper draws back, first
 * from the ink lines, then from the paint. The painting is moved with a transform, and the
 * box scrolled there at the end, in the same frame.
 */
function useSailing(
  arrival: VoyageArrival | null,
  voyage: Voyage,
  onArrived: () => void,
  onLight: (() => void) | undefined,
  layers: Layers,
) {
  const callbacks = useRef({ onArrived, onLight });
  useEffect(() => {
    callbacks.current = { onArrived, onLight };
  });
  const { view: viewRef, strip, paper, ink } = layers;
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!arrival || !view) return;
    const unit = view.clientHeight / 800;
    // The danger is where the journey rests: it sets off from there.
    if (voyage.danger) view.scrollLeft = waitingRest(view, voyage);
    const from = view.scrollLeft;
    const to = restOf(view, strip.current?.offsetWidth ?? 0, arrival);
    // The paper goes all the way out of the view.
    const reveal = to + view.clientWidth - (voyage.edge - EDGE_HALF) * unit;
    const animations: Animation[] = [];
    let current = true;
    let light: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (!current) return;
      for (const animation of animations) animation.cancel();
      view.scrollLeft = to;
      // At once, or the paper lies over the painting again until React takes it away.
      flushSync(() => callbacks.current.onArrived());
    };
    if (!motionEnabled() || typeof view.animate !== 'function') {
      queueMicrotask(finish);
    } else if (voyage.danger && strip.current) {
      animations.push(...throughStorm(view, strip.current, voyage, arrival, to - from));
      light = setTimeout(() => callbacks.current.onLight?.(), STORM_MS * LIGHT_AT);
      Promise.all(animations.map((animation) => animation.finished)).then(finish, () => {});
    } else {
      const move = (element: Element | null, by: number, duration: number, delay = 0) => {
        if (!element) return;
        animations.push(
          element.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${by}px)` }], {
            duration,
            delay,
            easing: GENTLE,
            fill: 'both',
          }),
        );
      };
      const drawBack = (cover: HTMLElement | null, duration: number, delay = 0) => {
        move(cover, reveal, duration, delay);
        move(cover?.firstElementChild ?? null, -reveal, duration, delay);
      };
      move(strip.current, from - to, SAIL_MS);
      move(part(strip.current, 'ride'), (arrival.boat - voyage.boat) * unit, SAIL_MS / 1.05);
      drawBack(paper.current, SAIL_MS * 0.62);
      drawBack(ink.current, SAIL_MS * 0.8, SAIL_MS * 0.2);
      Promise.all(animations.map((animation) => animation.finished)).then(finish, () => {});
    }
    return () => {
      current = false;
      clearTimeout(light);
      for (const animation of animations) animation.cancel();
    };
  }, [arrival, voyage, viewRef, strip, paper, ink]);
}

const part = (box: Element | null, name: string) =>
  box?.querySelector<HTMLElement>(`[data-part="${name}"]`) ?? null;

/** Through a Sunday's danger takes longer. */
const STORM_MS = 9000;
/** When it begins to leave, and when the title is in the light, as shares of the time. */
const LEAVES_AT = 0.36;
const LIGHT_AT = 0.6;
/** How wide its soft left side is (`--soft` in Storm.css). */
const SOFT = 400;
/** Moves are worked out for so many moments, and straight between them. */
const MOMENTS = 90;

const gently = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/**
 * Into the danger, then it leaves: its left side goes over the view, and today's country is
 * there. On the page around the painting it leaves in step (`[data-part="clearing"]`).
 */
function throughStorm(
  view: HTMLElement,
  strip: HTMLElement,
  voyage: Voyage,
  arrival: VoyageArrival,
  /** How far the view goes, in screen px. */
  way: number,
): Animation[] {
  const unit = view.clientHeight / 800;
  const start = view.scrollLeft;
  const { danger, boat, ride } = voyage;
  if (!danger) return [];
  const animations: Animation[] = [];
  const film = (element: Element | null, frame: (t: number) => Keyframe) => {
    if (!element) return;
    const moments = Array.from({ length: MOMENTS + 1 }, (_, i) => i / MOMENTS);
    animations.push(
      element.animate(
        moments.map((t) => ({ ...frame(t), offset: t })),
        { duration: STORM_MS, fill: 'both' },
      ),
    );
  };
  const shift = (x: number) => ({ transform: `translateX(${x}px)` });

  const viewAt = (t: number) => way * gently(t * 1.02);
  film(strip, (t) => shift(-viewAt(t)));

  // A ride over land may end early, at a shore where the boat takes over.
  const pace = arrival.ship === null ? 1.02 : 2.4;
  const rideAt = (t: number) => (arrival.boat - boat) * gently(t * pace);
  for (const element of strip.querySelectorAll<HTMLElement>('[data-part="ride"]')) {
    film(element, (t) => shift(rideAt(t) * unit));
    const steps = walk(element, STORM_MS / pace);
    if (steps) animations.push(steps);
  }
  const { ship } = voyage;
  if (ship !== null && arrival.ship !== null) {
    const by = arrival.ship - ship;
    for (const element of strip.querySelectorAll('[data-part="ship"]')) {
      film(element, (t) => shift(by * unit * gently((t - LEAVES_AT) / 0.6)));
    }
  }
  if (ride === 'boat') {
    const waves = part(strip, 'waves')?.getAnimations()[0]?.currentTime;
    const phase = typeof waves === 'number' ? waves / WAVE_MS : 0;
    const shore = danger.water ?? danger.from;
    film(strip.querySelector('.storm-swell .journey-boat img'), (t) =>
      onWaves(boat - shore + rideAt(t), phase + (t * STORM_MS) / WAVE_MS),
    );
  }

  film(part(strip, 'unknown'), (t) => ({ opacity: gently((LEAVES_AT - t) / 0.08) }));

  // The page's width is crossed, of which the painting may be a part.
  const page = view.closest('.voyage') ?? view;
  const beside = view.getBoundingClientRect().x - page.getBoundingClientRect().x;
  const leaving = (t: number) =>
    t < LEAVES_AT ? 0 : (page.clientWidth + SOFT) * ((t - LEAVES_AT) / (1 - LEAVES_AT)) ** 1.25;
  const clear = (box: Element | null, by: (t: number) => number) => {
    film(box, (t) => shift(by(t)));
    film(box?.firstElementChild ?? null, (t) => shift(-by(t)));
  };
  // From where it began, off the view, it comes to the view's left side first.
  const left = danger.from * unit - SOFT / 2 - start;
  clear(part(strip, 'storm'), (t) =>
    t < LEAVES_AT ? 0 : leaving(t) - beside - SOFT + viewAt(t) - left,
  );
  for (const box of page.querySelectorAll('[data-part="clearing"]')) {
    const off = box.closest('.journey') ? beside : 0;
    clear(box, (t) => Math.max(0, leaving(t) - off));
  }
  return animations;
}

export default Journey;
