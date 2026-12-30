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
import type { JourneyPicture, Stretch, Voyage, VoyageArrival, VoyageDay } from '../../data/voyage';
import { motionEnabled } from '../../settings/motion';
import './Journey.css';
import dayRibbonUrl from './day-ribbon.webp';
import { beforeOf, missedEdges, underInk } from './missedEdges';
import mistUrl from './mist.webp';
import { DRAWS, PATIENCE_MS, picturesReady } from './picturesReady';
import Crew, { LeftBehind } from './rides/Crew';
import Dive from './rides/Dive';
import { sunk } from './rides/divePlan';
import { filmDive, filmTrip, filmer } from './rides/film';
import { gently, restPictures, ridePictures } from './rides/rides';
import {
  awaiting,
  clearBy,
  joinsToday,
  lastPart,
  middleOf,
  planTrip,
  restingAt,
  type Trip,
} from './rides/trip';
import { dangerPictures, unknownBehind } from './storm/dangers';
import { CUT, TOWER, passing } from './storm/passing';
import Storm, { Falling, StormBack } from './storm/Storm';
import { WAVE_MS, onWaves, wavesNow } from './storm/swell';

/** `waiting` before the round, `sailing` to today's country, `arrived` after. */
export type JourneyPhase = 'waiting' | 'sailing' | 'arrived';

/** The mist rolls away until this share of the view is clear, and stays ahead of the crew. */
const CLEAR = 0.86;
const LIFT_S = 3.2;
/** For a player who wasn't there yesterday the view rests this far (px) into the mist. */
const IN_MIST = 500;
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
  /** All that is in view at first can be drawn: until then it is bare paper. */
  painted: boolean;
  onPainted: () => void;
  onArrived: () => void;
  /** A Sunday's danger is leaving: light comes from the left. */
  onLight?: () => void;
}

/** What rests in the middle of the view before the round. */
const restsAt = (voyage: Voyage) => (joinsToday(voyage) ? voyage.mist + IN_MIST : voyage.rest.at);

const px = (properties: Record<string, number>) => properties as CSSProperties;

/**
 * The journey so far, a long painting to slide along. It is made of plain pictures in a box
 * that scrolls, and sailing on moves whole layers with the Web Animations API, so nothing is
 * drawn by script and a phone keeps it smooth.
 */
function Journey({ voyage, arrival, phase, painted, onPainted, onArrived, onLight }: JourneyProps) {
  const viewRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const mistRef = useRef<HTMLImageElement>(null);
  const inkBefore = voyage.beforeInk !== null;
  const days = arrival && phase === 'arrived' ? [...voyage.days, arrival.day] : voyage.days;

  const danger = phase === 'arrived' ? null : voyage.danger;
  const now = phase === 'waiting' || !arrival ? null : arrival;
  const joins = joinsToday(voyage);
  const middle = now ? middleOf(now) : restsAt(voyage);
  const { mist } = now ?? voyage;
  const resting = phase !== 'sailing' && danger ? 'end' : middle;
  // On the way the view follows the crew, which may end further on than what is looked at then.
  const furthest = now && phase === 'sailing' ? Math.max(middle, now.way.at(-1)!.to) : middle;

  useKeptPlace(viewRef, resting, phase === 'arrived');
  const check = usePainting(
    viewRef,
    voyage,
    phase === 'arrived' && arrival ? arrival.way.at(-1)! : voyage.rest,
    painted,
    onPainted,
  );
  const shown = useDayInView(viewRef, days, phase, danger ? null : mist);
  const drag = useMouseDrag(viewRef, phase !== 'sailing');

  useSailing(phase === 'sailing' ? arrival : null, voyage, onArrived, onLight, {
    view: viewRef,
    strip: stripRef,
    mist: mistRef,
  });

  const way = now
    ? joins
      ? lastPart(now.way, restsAt(voyage))
      : now.way
    : joins
      ? null
      : restingAt(voyage.rest);
  const dives = phase === 'sailing' ? way?.find(({ craft }) => craft?.reef)?.craft : undefined;
  const pieces = { view: viewRef, painted, onLoaded: check };
  const last = (arrival?.day ?? voyage.days.at(-1))?.picture ?? voyage.before.at(-1);
  return (
    <div className="journey">
      <div
        ref={viewRef}
        className={`journey-view journey-view--${phase}${painted ? '' : ' journey-view--unpainted'}`}
        role="region"
        aria-label="The journey so far"
        tabIndex={0}
        {...drag}
      >
        <div
          ref={stripRef}
          className={`journey-strip${danger && !now ? ' journey-strip--danger' : ''}`}
          style={px({ '--mist': mist, '--middle': furthest })}
        >
          {beforeOf(voyage).map((picture) => (
            <Piece key={picture.url} {...pieces} picture={picture} alt="" />
          ))}
          {voyage.days.map(
            (day, i) =>
              !underInk(voyage.days, i, inkBefore) && (
                <Piece
                  key={day.date}
                  {...pieces}
                  picture={day.picture}
                  under={day.missed ? day.ink?.url : undefined}
                  alt={altOf(day)}
                />
              ),
          )}
          {arrival && (
            <Piece
              {...pieces}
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
                  {...pieces}
                  picture={day.ink}
                  alt={underInk(voyage.days, i, inkBefore) ? altOf(day) : ''}
                  className={missedEdges(voyage.days, i, inkBefore)}
                />
              ),
          )}
          {last && (
            <span className="journey-end" style={px({ '--from': last.from + last.width })} />
          )}
          <LeftBehind stops={voyage.left} onLoaded={check} />
          {way && (
            <Crew way={way} arrived={phase === 'arrived'} setsOff={now !== null} onLoaded={check} />
          )}
          {now?.front && phase === 'sailing' && <Piece {...pieces} picture={now.front} now />}
          {[...voyage.days, ...(arrival ? [arrival.day] : [])].map(
            (day) =>
              day.veil && (
                <Piece
                  key={day.date}
                  {...pieces}
                  picture={day.veil}
                  className={`journey-veil${day === arrival?.day ? ' journey-veil--today' : ''}`}
                  now={day === arrival?.day}
                  drifts
                />
              ),
          )}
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
          {danger && way && <Storm voyage={voyage} danger={danger} way={way} resting={!now} />}
        </div>
      </div>
      {dives?.reef && <Dive craft={dives} reef={dives.reef} />}
      {danger && painted && (
        <div className="storm-page">
          <Falling kind={danger.kind} on="painting" />
          <StormBack kind={danger.kind} heap />
        </div>
      )}
      <p
        className={`journey-day day-colours${shown && painted ? ' journey-day--shown' : ''}`}
        aria-hidden="true"
      >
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
  painted,
  onLoaded,
  picture,
  under,
  alt = '',
  className = '',
  now = false,
  drifts = false,
}: {
  view: RefObject<HTMLDivElement | null>;
  painted: boolean;
  onLoaded: () => void;
  picture: JourneyPicture;
  /** The ink lines that lie over it: it isn't seen before them. */
  under?: string;
  alt?: string;
  className?: string;
  now?: boolean;
  /** Mist that moves a little, while it is in sight: many at once would be much for a phone. */
  drifts?: boolean;
}) {
  const ref = useRef<HTMLImageElement>(null);
  const [near, setNear] = useState(now || !DRAWS);
  const [loaded, setLoaded] = useState(false);
  const [covered, setCovered] = useState(under === undefined);
  useEffect(() => {
    if (near || !ref.current) return;
    // What is in view first, then half a screen ahead on each side.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { root: view.current, rootMargin: painted ? '0px 50%' : '0px' },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [near, view, painted]);
  useEffect(() => {
    const piece = ref.current;
    if (!drifts || !DRAWS || !piece) return;
    const observer = new IntersectionObserver(
      (entries) => {
        // Set here: nothing else changes with it.
        piece.toggleAttribute('data-drifts', entries.at(-1)?.isIntersecting === true);
      },
      { root: view.current, rootMargin: '0px 25%' },
    );
    observer.observe(piece);
    return () => observer.disconnect();
  }, [drifts, view]);
  useEffect(() => {
    if (!near || under === undefined) return;
    let current = true;
    void picturesReady([under]).then(() => current && setCovered(true));
    return () => {
      current = false;
    };
  }, [near, under]);
  return (
    <img
      ref={ref}
      className={`journey-piece ${className}${under ? ' journey-piece--under' : ''}${
        (loaded && covered) || now ? '' : ' journey-piece--waiting'
      }`}
      src={near ? picture.url : undefined}
      alt={alt}
      draggable={false}
      fetchPriority={painted ? undefined : 'high'}
      onLoad={() => {
        setLoaded(true);
        onLoaded();
      }}
      style={px({ '--from': picture.from, '--width': picture.width })}
    />
  );
}

/**
 * Says once when all in view at first can be drawn: the pieces of the painting, the crew, the mist
 * and a Sunday's danger. The function it gives is to be called when a piece has loaded.
 */
function usePainting(
  viewRef: RefObject<HTMLDivElement | null>,
  voyage: Voyage,
  /** Where the crew is. */
  rest: Pick<Stretch, 'craft'>,
  painted: boolean,
  onPainted: () => void,
): () => void {
  const others = useRef(false);
  const check = useCallback(() => {
    const view = viewRef.current;
    if (painted || !view || !others.current) return;
    const { left, right } = view.getBoundingClientRect();
    const missing = [
      ...view.querySelectorAll<HTMLImageElement>('.journey-piece, .journey-craft img'),
    ].some((piece) => {
      const box = piece.getBoundingClientRect();
      return box.right > left && box.left < right && !(piece.complete && piece.naturalWidth);
    });
    if (!missing) onPainted();
  }, [viewRef, painted, onPainted]);
  useEffect(() => {
    if (painted) return;
    if (!DRAWS) {
      onPainted();
      return;
    }
    let current = true;
    const pictures = [
      dayRibbonUrl,
      ...ridePictures([voyage.rest, ...voyage.left]),
      ...restPictures(rest),
      ...(voyage.danger ? dangerPictures(voyage.danger) : [mistUrl]),
    ];
    void picturesReady(pictures).then(() => {
      if (!current) return;
      others.current = true;
      check();
    });
    // A picture that never comes doesn't keep the rest away.
    const patience = setTimeout(onPainted, PATIENCE_MS);
    return () => {
      current = false;
      clearTimeout(patience);
    };
  }, [voyage, rest, painted, onPainted, check]);
  return check;
}

/**
 * Exact, as `--px` in the CSS is. `clientHeight` is rounded: by the end of a painting this long,
 * places worked out from it are hundreds of px off.
 */
const heightOf = (view: Element) => view.getBoundingClientRect().height;

/** Where the view rests: with a place on the painting in the middle, or at the end. */
function restOf(view: HTMLElement, resting: number | 'end'): number {
  const end = Math.max(0, view.scrollWidth - view.clientWidth);
  if (resting === 'end') return end;
  const at = (resting / 800) * heightOf(view) - view.clientWidth / 2;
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
    let height = heightOf(view);
    let width = view.clientWidth;
    let middle = view.scrollLeft + width / 2;
    let atRest = true;
    const note = () => {
      // A resize scrolls too: only a scroll at the known size is the player's.
      if (heightOf(view) !== height || view.clientWidth !== width) return;
      middle = view.scrollLeft + width / 2;
      atRest = Math.abs(view.scrollLeft - rest()) <= AT_REST;
    };
    const observer = new ResizeObserver(() => {
      if (heightOf(view) === height && view.clientWidth === width) return;
      middle *= heightOf(view) / height;
      height = heightOf(view);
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
    if (!view || heightOf(view) === 0) return -1;
    if (mist === null && view.scrollLeft >= view.scrollWidth - view.clientWidth - AT_REST) {
      return -1;
    }
    const middle = ((view.scrollLeft + view.clientWidth / 2) / heightOf(view)) * 800;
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
      const way = joinsToday(voyage) ? lastPart(arrival.way, restsAt(voyage)) : arrival.way;
      const trip = planTrip(way, arrival.docks, arrival.ground);
      const duration = Math.max(danger ? STORM_MS : 0, trip.length * 1000);
      const film = filmer(duration);
      const unit = heightOf(view) / 800;
      const seconds = (t: number) => (t * duration) / 1000;

      // It sets off from where the journey rests.
      const start = danger ? Math.max(0, dangerRest(view, voyage)) : restOf(view, restsAt(voyage));
      view.scrollLeft = start;
      const to = restOf(view, middleOf(arrival));
      const crewAt = (t: number) =>
        Math.max(0, trip.eye(t * trip.length) * unit - view.clientWidth / 2);
      const [first, last] = [start - crewAt(0), to - crewAt(1)];
      // On a phone a danger is seen from further on than the crew is: they come to the view then.
      const wait =
        danger && first > 1
          ? awaiting(start, view.clientWidth, (s) => crewAt((s * 1000) / duration))
          : null;
      const follow = (t: number) =>
        wait?.(seconds(t)) ?? crewAt(t) + first * (1 - gently(seconds(t) / FOLLOW_S));
      const viewAt = (t: number) =>
        follow(t) + last * gently(1 - (duration / 1000 - seconds(t)) / LOOK_S);
      const deep = way.findIndex(({ craft }) => craft?.reef);
      // The view goes down with the submarine.
      const sinks = (t: number) =>
        deep < 0 ? 0 : sunk(trip.under(deep, t * trip.length)).view * unit;
      film.move(strip, (t) => shift(start - viewAt(t), -sinks(t)));
      filmTrip(film, strip, way, trip, unit);
      filmDive(film, view.parentElement!, way, trip, unit, view.clientWidth, viewAt);
      if (danger) {
        const by = clearBy(way, trip, arrival.front?.from);
        const gone = (t: number) => viewAt(t) - start;
        const lit = throughStorm(film, view, strip, voyage, trip, gone, duration, by);
        light = setTimeout(() => callbacks.current.onLight?.(), duration * lit);
      } else {
        // It rolls away in view, and at the end lies where today's country ends.
        const width = view.clientWidth;
        const clearFrom = (voyage.mist * unit - start) / width;
        const clearTo = (arrival.mist * unit - to) / width;
        const clear = (t: number) =>
          clearFrom +
          (CLEAR - clearFrom) * gently(seconds(t) / LIFT_S) +
          (clearTo - CLEAR) * gently(1 - (duration / 1000 - seconds(t)) / LOOK_S);
        film.move(mistRef.current, (t) =>
          shift(Math.min(0, viewAt(t) + clear(t) * width - arrival.mist * unit)),
        );
      }
      animations = film.animations;
      // All from now, as the storm's waves are (`wavesNow`), not from when each is first drawn.
      const now = document.timeline.currentTime;
      for (const animation of animations) animation.startTime = now;
      Promise.all(animations.map((animation) => animation.finished)).then(finish, () => {});
    }
    return () => {
      current = false;
      clearTimeout(light);
      cancel();
    };
  }, [arrival, voyage, viewRef, stripRef, mistRef]);
}

/** By a stylesheet, not by a script. */
const isCss = (animation: Animation) => animation instanceof CSSAnimation;

const shift = (x: number, y = 0) => ({ transform: `translate(${x}px, ${y}px)` });

const part = (box: Element | null, name: string) =>
  box?.querySelector<HTMLElement>(`[data-part="${name}"]`) ?? null;

/** Through a Sunday's danger takes at least this long. */
const STORM_MS = 9000;
/** How wide its soft side is, on the painting and of its shadow on the paper (`--soft` in Storm.css). */
const SOFT = 400;
/** The empty edge of the storm on the painting (`--storm-edge` in Storm.css). */
const EDGE = 4;
/** Into the page's title: it goes dark again (0.6 s) when the great cloud is here. */
const TITLE = 60;

/** Where the view rests in it: the end of `.journey-strip--danger`, worked out as there. */
function dangerRest(view: HTMLElement, { mist, rest }: Voyage): number {
  const unit = heightOf(view) / 800;
  const width = view.clientWidth;
  return window.matchMedia?.('(min-width: 700px)').matches
    ? rest.at * unit - width / 2
    : mist * unit + Math.max(215 * unit, 0.3 * width) - width;
}

/**
 * Into the danger, then its back rolls over the page and takes it along (`passing.ts`), and
 * today's country is there. On the page around the painting it leaves in step
 * (`[data-part="clearing"]`). Gives when the title is in the light, as a share of the time.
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
  /** It has passed the crew by then: it leaves sooner and faster if it must. */
  by: number,
): number {
  const unit = heightOf(view) / 800;
  const start = view.scrollLeft;
  const { danger, rest } = voyage;
  const page = view.closest('.voyage') ?? view;
  if (!danger) return 1;
  // The page's width is crossed, of which the painting may be a part.
  const beside = view.getBoundingClientRect().x - page.getBoundingClientRect().x;
  const cloud = TOWER.width * unit;
  const { cut, rolled, reaches } = passing({
    page: page.clientWidth,
    cloud,
    // The crew is in the middle of the view.
    crew: beside + view.clientWidth / 2,
    by: (by * duration) / 1000,
    duration: duration / 1000,
  });
  if (danger.kind === 'sea' && rest.ride === 'boat') {
    const phase = wavesNow();
    const shore = danger.water ?? danger.from;
    // The boat rides the waves until the cut has come to it, behind the great cloud.
    const stormy = (t: number) =>
      beside + trip.rideAt(0, t * trip.length) * unit - start - gone(t) > cut(t) ? 1 : 0;
    // It is there twice, on the waves and on the calm sea under them: in step.
    const inStorm = strip.querySelector('.storm-swell .journey-boat');
    const bob = inStorm?.getAnimations().find(isCss);
    for (const boat of strip.querySelectorAll('[data-part="ride-0"] .journey-boat')) {
      const own = boat.getAnimations().find(isCss);
      if (own && bob?.startTime) own.startTime = bob.startTime;
      film.move(
        boat,
        (t) =>
          onWaves(
            trip.rideAt(0, t * trip.length) - shore,
            phase + (t * duration) / WAVE_MS,
            stormy(t),
          ),
        'add',
      );
    }
  }
  const clear = (box: Element | null, by: (t: number) => number) => {
    film.move(box, (t) => shift(by(t)));
    film.move(box?.firstElementChild ?? null, (t) => shift(-by(t)));
  };
  // From where it begins it comes to the view's left side first. In a low, wide view that is in sight.
  const left = danger.from * unit - SOFT / 2 - EDGE - start;
  const storm = part(strip, 'storm');
  storm?.toggleAttribute('data-side', left + SOFT + EDGE > 0);
  clear(storm, (t) => Math.max(0, cut(t) - beside + gone(t) - left));
  for (const box of page.querySelectorAll('[data-part="clearing"]')) {
    const off = box.closest('.journey') ? beside : 0;
    // The middle of a soft side is where the cut is.
    const soft = box.matches('.storm-clearing--soft') ? SOFT / 2 : 0;
    clear(box, (t) => Math.max(0, cut(t) - off + soft));
  }
  for (const tower of page.querySelectorAll('[data-part="tower"]')) {
    const box = tower.parentElement!;
    const off = box.closest('.journey') ? beside : 0;
    const width = (tower.getBoundingClientRect().height * TOWER.width) / TOWER.height;
    film.move(tower, (t) => shift(cut(t) - off - CUT * width));
    // The lower cloud is nearer by, so it goes faster.
    const middle = page.clientWidth / 2;
    film.move(part(box, 'heap'), (t) =>
      shift((cut(t) - middle) * 1.22 + middle - off - 0.3 * cloud),
    );
    const sunlight = part(box, 'sunlight');
    const bright = sunlight?.offsetWidth ?? 0;
    film.move(sunlight, (t) => ({
      ...shift(cut(t) - off - 0.34 * width - 0.6 * bright),
      opacity: 0.95 * gently(rolled(t) / 0.35) * (1 - gently((rolled(t) - 0.62) / 0.38)),
    }));
  }
  return reaches(TITLE + beside);
}

export default Journey;
