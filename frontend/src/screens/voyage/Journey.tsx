import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import type { JourneyPicture, Voyage, VoyageArrival, VoyageDay } from '../../data/voyage';
import { motionEnabled } from '../../settings/motion';
import './Journey.css';
import { missedEdges } from './missedEdges';
import mistUrl from './mist.webp';
import Crew, { LeftBehind } from './rides/Crew';
import { filmTrip, filmer } from './rides/film';
import { gently, middleOf, planTrip, restingAt, type Trip } from './rides/trip';
import { unknownBehind } from './storm/dangers';
import Storm, { Falling } from './storm/Storm';
import { WAVE_MS, onWaves } from './storm/swell';

/** `waiting` before the round, `sailing` to today's country, `arrived` after. */
export type JourneyPhase = 'waiting' | 'sailing' | 'arrived';

/** How long the mist takes to lift. */
const LIFT_S = 3.2;
/** The view turns from where it rests to the crew, and at the end to the day's landmark. */
const FOLLOW_S = 1.5;
const LOOK_S = 2.5;
/** This far into the mist nothing is seen. */
const DEEP = 350;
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
  const mistRef = useRef<HTMLImageElement>(null);
  const days = arrival && phase === 'arrived' ? [...voyage.days, arrival.day] : voyage.days;

  const danger = phase === 'arrived' ? null : voyage.danger;
  const now = phase === 'waiting' || !arrival ? null : arrival;
  const middle = now ? middleOf(now) : voyage.rest.at;
  const { mist } = now ?? voyage;
  const resting = phase !== 'sailing' && danger ? 'end' : middle;

  useKeptPlace(viewRef, resting, phase === 'arrived');
  const shown = useDayInView(viewRef, days, phase, danger ? null : mist);
  const drag = useMouseDrag(viewRef, phase !== 'sailing');

  useSailing(phase === 'sailing' ? arrival : null, voyage, onArrived, onLight, {
    view: viewRef,
    strip: stripRef,
    mist: mistRef,
  });

  const way = now?.way ?? restingAt(voyage.rest);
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
          className={`journey-strip${danger && !now ? ' journey-strip--danger' : ''}`}
          style={px({ '--mist': mist, '--middle': middle })}
        >
          {voyage.before.map((picture) => (
            <Piece key={picture.url} view={viewRef} picture={picture} alt="" />
          ))}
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
          <LeftBehind stops={voyage.left} />
          <Crew way={way} arrived={phase === 'arrived'} />
          {(!danger || now) && (
            <img
              ref={mistRef}
              className="journey-mist"
              src={mistUrl}
              alt=""
              draggable={false}
              style={px({ '--from': mist })}
            />
          )}
          {!now && (
            <p className="visually-hidden">
              {danger ? unknownBehind(danger.kind) : 'Today’s country, still unknown in the mist'}
            </p>
          )}
          {danger && <Storm voyage={voyage} danger={danger} way={way} />}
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
            <span>{shown.name}</span> <em>{shortDate(shown.date)}</em>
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
  `${day.name}, ${shortDate(day.date)}${day.early ? ', before you joined' : day.missed ? ', missed' : ''}`;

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

/** Where the view rests: with a place on the painting in the middle, or at the end. */
function restOf(view: HTMLElement, resting: number | 'end'): number {
  const end = Math.max(0, view.scrollWidth - view.clientWidth);
  if (resting === 'end') return end;
  const at = (resting / 800) * view.clientHeight - view.clientWidth / 2;
  return Math.min(end, Math.max(0, at));
}

/** Opens where the journey rests, and stays at the same place when the box changes size. */
function useKeptPlace(
  viewRef: RefObject<HTMLDivElement | null>,
  resting: number | 'end',
  arrived: boolean,
) {
  const restingRef = useRef(resting);
  useLayoutEffect(() => {
    restingRef.current = resting;
  });
  // Also when the way there was skipped.
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (view) view.scrollLeft = restOf(view, restingRef.current);
  }, [viewRef, arrived]);
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view || typeof ResizeObserver === 'undefined') return;
    const rest = () => restOf(view, restingRef.current);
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

/** The day in the middle of the view; null deep in the mist, at rest in a danger and while sailing. */
function useDayInView(
  viewRef: RefObject<HTMLDivElement | null>,
  days: readonly VoyageDay[],
  phase: JourneyPhase,
  /** Null in a danger. */
  mist: number | null,
): VoyageDay | null {
  const [index, setIndex] = useState(-1);
  const find = useCallback(() => {
    const view = viewRef.current;
    if (!view || view.clientHeight === 0) return -1;
    if (mist === null && view.scrollLeft >= view.scrollWidth - view.clientWidth - AT_REST) {
      return -1;
    }
    const middle = ((view.scrollLeft + view.clientWidth / 2) / view.clientHeight) * 800;
    if (mist !== null && middle > mist + DEEP) return -1;
    return days.findLastIndex((day) => middle >= day.from);
  }, [viewRef, days, mist]);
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

interface Layers {
  view: RefObject<HTMLDivElement | null>;
  strip: RefObject<HTMLDivElement | null>;
  mist: RefObject<HTMLImageElement | null>;
}

/**
 * On to today's country: the mist lifts, and the crew rides to where it changes and travels on,
 * with the view after it. The painting is moved with a transform, and the box scrolled there at
 * the end, in the same frame.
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
  const { view: viewRef, strip: stripRef, mist: mistRef } = layers;
  useLayoutEffect(() => {
    const view = viewRef.current;
    const strip = stripRef.current;
    if (!arrival || !view || !strip) return;
    let current = true;
    let light: ReturnType<typeof setTimeout> | undefined;
    let animations: Animation[] = [];
    const cancel = () => {
      for (const animation of animations) animation.cancel();
    };
    const finish = () => {
      if (!current) return;
      cancel();
      // At once, or the crew is back where it began until React has moved it.
      flushSync(() => callbacks.current.onArrived());
    };
    if (!motionEnabled() || typeof view.animate !== 'function') {
      queueMicrotask(finish);
    } else {
      const { danger } = voyage;
      const trip = planTrip(arrival.way, arrival.docks);
      const duration = Math.max(danger ? STORM_MS : 0, trip.length * 1000);
      const film = filmer(duration);
      const unit = view.clientHeight / 800;
      const seconds = (t: number) => (t * duration) / 1000;

      // It sets off from where the journey rests.
      const start = danger ? Math.max(0, dangerRest(view, voyage)) : restOf(view, voyage.rest.at);
      view.scrollLeft = start;
      const to = restOf(view, middleOf(arrival));
      const crewAt = (t: number) =>
        Math.max(0, trip.eye(t * trip.length) * unit - view.clientWidth / 2);
      const [first, last] = [start - crewAt(0), to - crewAt(1)];
      const viewAt = (t: number) =>
        crewAt(t) +
        first * (1 - gently(seconds(t) / FOLLOW_S)) +
        last * gently(1 - (duration / 1000 - seconds(t)) / LOOK_S);
      film.move(strip, (t) => shift(start - viewAt(t)));
      filmTrip(film, strip, arrival.way, trip, unit);
      if (danger) {
        throughStorm(film, view, strip, voyage, trip, (t) => viewAt(t) - start, duration);
        light = setTimeout(() => callbacks.current.onLight?.(), duration * LIGHT_AT);
      } else {
        const by = (arrival.mist - voyage.mist) * unit;
        film.move(mistRef.current, (t) => shift(-by * (1 - gently(seconds(t) / LIFT_S))));
      }
      animations = film.animations;
      Promise.all(animations.map((animation) => animation.finished)).then(finish, () => {});
    }
    return () => {
      current = false;
      clearTimeout(light);
      cancel();
    };
  }, [arrival, voyage, viewRef, stripRef, mistRef]);
}

const shift = (x: number) => ({ transform: `translateX(${x}px)` });

const part = (box: Element | null, name: string) =>
  box?.querySelector<HTMLElement>(`[data-part="${name}"]`) ?? null;

/** Through a Sunday's danger takes at least this long. */
const STORM_MS = 9000;
/** When it begins to leave, and when the title is in the light, as shares of the time. */
const LEAVES_AT = 0.36;
const LIGHT_AT = 0.6;
/** How wide its soft left side is (`--soft` in Storm.css). */
const SOFT = 400;

/** Where the view rests in it: the end of `.journey-strip--danger`, worked out as there. */
function dangerRest(view: HTMLElement, { mist, rest }: Voyage): number {
  const unit = view.clientHeight / 800;
  const width = view.clientWidth;
  return window.matchMedia?.('(min-width: 700px)').matches
    ? rest.at * unit - width / 2
    : mist * unit + Math.max(215 * unit, 0.3 * width) - width;
}

/**
 * Into the danger, then it leaves: its left side goes over the view, and today's country is
 * there. On the page around the painting it leaves in step (`[data-part="clearing"]`).
 */
function throughStorm(
  film: ReturnType<typeof filmer>,
  view: HTMLElement,
  strip: HTMLElement,
  voyage: Voyage,
  trip: Trip,
  /** How far the view has gone, in screen px. */
  gone: (t: number) => number,
  duration: number,
) {
  const unit = view.clientHeight / 800;
  const start = view.scrollLeft;
  const { danger, rest } = voyage;
  if (!danger) return;
  if (rest.ride === 'boat') {
    const waves = part(strip, 'waves')?.getAnimations()[0]?.currentTime;
    const phase = typeof waves === 'number' ? waves / WAVE_MS : 0;
    const shore = danger.water ?? danger.from;
    film.move(strip.querySelector('.storm-swell .journey-boat'), (t) =>
      onWaves(trip.rideAt(0, t * trip.length) - shore, phase + (t * duration) / WAVE_MS),
    );
  }

  film.move(part(strip, 'unknown'), (t) => ({ opacity: gently((LEAVES_AT - t) / 0.08) }));

  // The page's width is crossed, of which the painting may be a part.
  const page = view.closest('.voyage') ?? view;
  const beside = view.getBoundingClientRect().x - page.getBoundingClientRect().x;
  const leaving = (t: number) =>
    t < LEAVES_AT ? 0 : (page.clientWidth + SOFT) * ((t - LEAVES_AT) / (1 - LEAVES_AT)) ** 1.25;
  const clear = (box: Element | null, by: (t: number) => number) => {
    film.move(box, (t) => shift(by(t)));
    film.move(box?.firstElementChild ?? null, (t) => shift(-by(t)));
  };
  // From where it began, off the view, it comes to the view's left side first.
  const left = danger.from * unit - SOFT / 2 - start;
  clear(part(strip, 'storm'), (t) =>
    t < LEAVES_AT ? 0 : leaving(t) - beside - SOFT + gone(t) - left,
  );
  for (const box of page.querySelectorAll('[data-part="clearing"]')) {
    const off = box.closest('.journey') ? beside : 0;
    clear(box, (t) => Math.max(0, leaving(t) - off));
  }
}

export default Journey;
