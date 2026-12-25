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
import type { JourneyPicture, Voyage, VoyageArrival, VoyageDay } from '../../data/voyage';
import { motionEnabled } from '../../settings/motion';
import boatUrl from './boat.webp';
import './Journey.css';
import { missedEdges } from './missedEdges';
import mistUrl from './mist.webp';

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
}

const px = (properties: Record<string, number>) => properties as CSSProperties;

/**
 * The journey so far, a long painting to slide along. It is made of plain pictures in a box
 * that scrolls, and sailing on moves whole layers with the Web Animations API, so nothing is
 * drawn by script and a phone keeps it smooth.
 */
function Journey({ voyage, arrival, phase, onArrived }: JourneyProps) {
  const viewRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const boatRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const inkRef = useRef<HTMLDivElement>(null);
  const days = arrival && phase === 'arrived' ? [...voyage.days, arrival.day] : voyage.days;

  useKeptPlace(viewRef, phase === 'arrived' ? arrival : null);
  const shown = useDayInView(viewRef, days, phase);
  const drag = useMouseDrag(viewRef, phase !== 'sailing');

  useSailing(phase === 'sailing' ? arrival : null, voyage, onArrived, {
    view: viewRef,
    strip: stripRef,
    boat: boatRef,
    paper: paperRef,
    ink: inkRef,
  });

  const boat = arrival && phase === 'arrived' ? arrival.boat : voyage.boat;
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
              : { '--end': arrival.end, '--middle': (voyage.edge + arrival.end) / 2 },
          )}
        >
          {voyage.days.map((day) => (
            <Piece key={day.date} view={viewRef} picture={day.picture} alt={altOf(day)} />
          ))}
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
          {arrival && (
            <Piece
              view={viewRef}
              picture={arrival.day.picture}
              alt={phase === 'arrived' ? altOf(arrival.day) : ''}
              now
            />
          )}
          {arrival?.day.ink && phase !== 'arrived' && (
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
          {phase !== 'arrived' && (
            <Cover ref={paperRef} edge={voyage.edge}>
              <div className="journey-paper" />
            </Cover>
          )}
          {phase === 'waiting' && (
            <p className="journey-unknown" style={px({ '--from': voyage.edge })}>
              <span aria-hidden="true">?</span>
              <span className="visually-hidden">Today’s country, still unknown</span>
            </p>
          )}
          <div ref={boatRef} className="journey-boat" style={px({ '--from': boat })}>
            <img src={boatUrl} alt="" width={254} height={150} draggable={false} />
          </div>
        </div>
      </div>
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

/**
 * Where the journey rests: at its end before the round. After it the landmark is in the middle,
 * or the end is in view, which has the whole country in the middle on a wide screen.
 */
function restOf(view: HTMLElement, width: number, arrival: VoyageArrival | null): number {
  const end = Math.max(0, width - view.clientWidth);
  if (!arrival) return end;
  const landmark = ((arrival.boat + 390) / 800) * view.clientHeight;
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

type Layers = Record<'view' | 'strip' | 'boat' | 'paper' | 'ink', RefObject<HTMLDivElement | null>>;

/**
 * Sails to today's country: the boat and the view move on while the paper draws back, first
 * from the ink lines, then from the paint. The painting is moved with a transform, and the
 * box scrolled there at the end, in the same frame.
 */
function useSailing(
  arrival: VoyageArrival | null,
  voyage: Voyage,
  onArrived: () => void,
  layers: Layers,
) {
  const done = useRef(onArrived);
  useEffect(() => {
    done.current = onArrived;
  });
  const { view: viewRef, strip, boat, paper, ink } = layers;
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!arrival || !view) return;
    const unit = view.clientHeight / 800;
    const from = view.scrollLeft;
    const to = restOf(view, strip.current?.offsetWidth ?? 0, arrival);
    // The paper goes all the way out of the view.
    const reveal = to + view.clientWidth - (voyage.edge - EDGE_HALF) * unit;
    const animations: Animation[] = [];
    let current = true;
    const finish = () => {
      if (!current) return;
      for (const animation of animations) animation.cancel();
      view.scrollLeft = to;
      done.current();
    };
    if (!motionEnabled() || typeof view.animate !== 'function') {
      queueMicrotask(finish);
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
      move(boat.current, (arrival.boat - voyage.boat) * unit, SAIL_MS / 1.05);
      drawBack(paper.current, SAIL_MS * 0.62);
      drawBack(ink.current, SAIL_MS * 0.8, SAIL_MS * 0.2);
      Promise.all(animations.map((animation) => animation.finished)).then(finish, () => {});
    }
    return () => {
      current = false;
      for (const animation of animations) animation.cancel();
    };
  }, [arrival, voyage, viewRef, strip, boat, paper, ink]);
}

export default Journey;
