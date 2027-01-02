import { select } from 'd3-selection';
import 'd3-transition'; // adds selection.transition(), used for animated zooms
import { zoom, zoomIdentity, zoomTransform, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { cardsOverMap, coveredBy, NOTHING_COVERED, type Covered } from './covered';
import { MAP_WIDTH, type MapBounds, type MapGeometry } from './geometry';
import { nearestBounds, nearestX, shiftToFirstCopy, shiftTowards } from './wrap';
import { motionEnabled } from '../settings/motion';

/**
 * How far in the map can be zoomed on a desktop-sized map, as a multiple of the
 * full-map view: about 500 m a screen pixel, as deep as the map's detail is drawn for
 * (ADR 0042; 32 before, ADR 0004).
 */
export const MAX_ZOOM = 64;

/**
 * Screen pixels per map unit that `MAX_ZOOM` is meant for: a map about 1150 px wide.
 * Smaller maps (phones) may zoom further, so the deepest zoom shows the same detail on
 * every screen.
 */
const REFERENCE_PIXELS_PER_UNIT = 1.15;

/** Screen pixels per map unit at the deepest zoom, on every screen. */
export const DEEPEST_PIXELS_PER_UNIT = MAX_ZOOM * REFERENCE_PIXELS_PER_UNIT;

/** The deepest zoom for a map drawn at `pixelsPerUnit`; 0 means "size unknown". */
export function maxZoomFor(pixelsPerUnit: number): number {
  if (pixelsPerUnit <= 0) return MAX_ZOOM;
  return MAX_ZOOM * Math.max(1, REFERENCE_PIXELS_PER_UNIT / pixelsPerUnit);
}

/** The same for a map with edges (ADR 0069): just as deep, and always a little closer than home. */
const flatMaxZoom = (pixelsPerUnit: number) =>
  pixelsPerUnit > 0 ? Math.max(4, DEEPEST_PIXELS_PER_UNIT / pixelsPerUnit) : MAX_ZOOM;

/** How much one press of the +/− buttons zooms. */
export const BUTTON_ZOOM_STEP = 2;

/** A wheel notch zooms by this power of 2: ten notches zoom 16×, d3-zoom's own step 4×. */
const WHEEL_SPEED = 2;

/** A closer look (`zoomTo`) zooms in by at least this much. */
const MIN_CLOSER_LOOK = 1.5;

/** Pointer movement (in px) after which a press counts as a drag, not a click. */
export const CLICK_DISTANCE = 4;
export const TAP_DISTANCE = 10;

/** Space kept around bounds that are moved into view, as a share of their size. */
const REVEAL_PADDING = 0.25;

const ANIMATION_MS = 300;

/** The closest the map stays for the next question, as a multiple of the home view (ADR 0062). */
export const NEXT_QUESTION_ZOOM = 1.5;

/** The move to the next question's view: a little slower than the player's own, so it is calmer. */
const NEXT_QUESTION_MS = 400;

/**
 * Set on the SVG while the player drags the map (the grabbing cursor). An attribute, not a
 * class: React owns the SVG's class.
 */
export const PANNING_ATTRIBUTE = 'data-panning';
const PAN_EVENTS = new Set(['mousemove', 'touchmove']);

/**
 * Where each map was last looking, by `MapGeometry.key`. Modes remount their map for every
 * question, so the view is kept here, for the next map to zoom out from (`initialView:
 * 'return'`). `home`: it was the home view, so the next map starts on its own.
 */
const remembered = new Map<MapGeometry['key'], { view: ZoomTransform; home: boolean }>();

export interface MapZoomControls {
  zoomIn(): void;
  zoomOut(): void;
  /** Back to the home view: the `home` bounds, or the whole map. */
  reset(): void;
  /**
   * Pans, and zooms out if needed, so the bounds are in view. Does nothing if they
   * already are, and never zooms in further than the current view.
   */
  reveal(bounds: MapBounds): void;
  /**
   * Zooms in on the bounds, to `pxPerUnit` screen px per map unit if they fit at it, and
   * always closer than now (until the deepest zoom).
   */
  zoomTo(bounds: MapBounds, pxPerUnit: number): void;
  /**
   * Moves the map only as far as needed to bring the bounds into view, at the same zoom
   * (ADR 0044: never zooms by itself). Bounds larger than the view are centred.
   */
  nudge(bounds: MapBounds): void;
  /** Zooms out for the next question, on a map that stays (ADR 0062); `'return'` does it itself. */
  nextQuestion(): void;
}

/** What the map shows right now. */
export interface MapView {
  /** Zoom level, 1 = the whole map. */
  k: number;
  /** Screen pixels per map unit at zoom 1; 0 when the size is unknown (e.g. in jsdom). */
  pixelsPerUnit: number;
  /** The zoom level of the home view. */
  homeK: number;
  /** Whether the map can't zoom in any further. */
  deepest: boolean;
  /**
   * The zoom as drawn: what is in view starts on the first copy of the map and may run on
   * into the second (ADR 0043).
   */
  transform: ZoomTransform;
  /** What is visible, in viewBox units (`visibleExtent`). */
  extent: MapBounds;
}

export interface MapZoomOptions {
  /** Which map it is, for the view it remembers; the world if left out. */
  mapKey?: MapGeometry['key'];
  /** Size of the map's viewBox. */
  width: number;
  height: number;
  /** Once round the world (ADR 0043); Infinity for a map with edges. */
  around?: number;
  /** A map that only shows: no gestures, always its home view (Alaska in its box). */
  fixed?: boolean;
  /**
   * `'home'` starts on the home view (`home`, or the whole map); `'return'` starts on the
   * last view of any map and glides out from it (`nextQuestionView`; a jump with animations off).
   */
  initialView: 'home' | 'return';
  /**
   * What the map starts on and `reset()` returns to, e.g. a region. The player can still
   * zoom out to the whole world.
   */
  home: MapBounds;
  /** The home view is only a part of what is asked about: see `nextQuestionView`. */
  roams?: boolean;
  /** Called on every change (including each animation frame) and on resize. */
  onZoom?: (view: MapView) => void;
  /** Called when a gesture or an animation starts (a wheel turn counts as one gesture). */
  onZoomStart?: () => void;
  /** Called when a gesture or an animation ends. */
  onZoomEnd?: () => void;
}

type Behavior = ZoomBehavior<SVGSVGElement, unknown>;

/**
 * What the map shows at zoom 1, in viewBox units: the viewBox, and the map beyond it when
 * the SVG's box has another shape (it keeps its aspect ratio, "meet", centred). Gestures
 * and views use all of it, so a region fills a frame of any shape (ADR 0036).
 */
export function visibleExtent(
  box: { width: number; height: number },
  width: number,
  height: number,
): MapBounds {
  const pixelsPerUnit = Math.min(box.width / width, box.height / height);
  // Size unknown (jsdom, or a map that isn't shown).
  if (!(pixelsPerUnit > 0)) {
    return [
      [0, 0],
      [width, height],
    ];
  }
  const extraX = Math.max(0, box.width / pixelsPerUnit - width) / 2;
  const extraY = Math.max(0, box.height / pixelsPerUnit - height) / 2;
  return [
    [0 - extraX, 0 - extraY], // never -0
    [width + extraX, height + extraY],
  ];
}

/** The bounds with some space around them (`REVEAL_PADDING`). */
function padded([[x0, y0], [x1, y1]]: MapBounds): MapBounds {
  const padX = (x1 - x0) * REVEAL_PADDING;
  const padY = (y1 - y0) * REVEAL_PADDING;
  return [
    [x0 - padX, y0 - padY],
    [x1 + padX, y1 + padY],
  ];
}

/** What of the visible extent is clear of the cards over the map (ADR 0087). */
function freeExtent(
  extent: RefObject<MapBounds>,
  covered: RefObject<Covered>,
  pixelsPerUnit: RefObject<number>,
): MapBounds {
  const [[left, top], [right, bottom]] = extent.current;
  const px = pixelsPerUnit.current || 1;
  // Cards over nearly all of it (very large text on a small screen): nothing to keep clear of.
  if ((covered.current.top + covered.current.bottom) / px > (bottom - top) * 0.8)
    return extent.current;
  return [
    [left, top + covered.current.top / px],
    [right, bottom - covered.current.bottom / px],
  ];
}

/** Room kept round bounds brought into view by `nudge`, as a share of the view. */
const NUDGE_MARGIN = 0.08;

/**
 * How far to move the view (`low` to `high`, one axis) so `from`–`to` is in it with some room:
 * 0 if it already is, its middle to the view's if it is too large to fit.
 */
export function nudgeBy(from: number, to: number, low: number, high: number): number {
  const margin = (high - low) * NUDGE_MARGIN;
  if (to - from > high - low - 2 * margin) return (from + to) / 2 - (low + high) / 2;
  if (from < low) return from - low - margin;
  if (to > high) return to - high + margin;
  return 0;
}

const middleOf = ([[left, top], [right, bottom]]: MapBounds): [number, number] => [
  (left + right) / 2,
  (top + bottom) / 2,
];

/** The view at zoom `k`, with map point `[x, y]` in the middle of `extent`. */
const centeredOn = ([x, y]: [number, number], k: number, extent: MapBounds) =>
  zoomIdentity
    .translate(...middleOf(extent))
    .scale(k)
    .translate(-x, -y);

/**
 * The view that fits `bounds` into the visible `extent` (as large as they fit, centered).
 * Not yet clamped to the zoom and pan limits.
 */
function viewOf(bounds: MapBounds, extent: MapBounds): ZoomTransform {
  const [[x0, y0], [x1, y1]] = bounds;
  const [[left, top], [right, bottom]] = extent;
  const k = Math.min(
    (right - left) / Math.max(x1 - x0, 1e-9),
    (bottom - top) / Math.max(y1 - y0, 1e-9),
  );
  return centeredOn(middleOf(bounds), k, extent);
}

/**
 * d3-zoom's default filter (no right-click, no ctrl+drag), plus: ignore events without a
 * window. Browsers always set `view`; synthetic events (e.g. user-event in jsdom) may
 * not, and d3-zoom needs it on mousedown.
 */
export function acceptsGesture(event: MouseEvent | WheelEvent | TouchEvent): boolean {
  const isWheel = event.type === 'wheel';
  const button = 'button' in event ? event.button : 0;
  return (!event.ctrlKey || isWheel) && !button && event.view != null;
}

/**
 * d3-zoom's wheel step, faster (ADR 0037). Not for a trackpad's pinch (a wheel event with
 * ctrlKey), which follows the fingers.
 */
export function wheelDelta(event: WheelEvent): number {
  const unit = event.deltaMode === 1 ? 0.05 : event.deltaMode ? 1 : 0.002;
  return -event.deltaY * unit * (event.ctrlKey ? 10 : WHEEL_SPEED);
}

/**
 * Keeps the browser from zooming the whole page over the map (issue #138). d3-zoom lets go of
 * a wheel event that changes nothing, as at the deepest zoom: a trackpad's pinch then zoomed
 * the window, and the wheel scrolled the page. Zooming out with the wheel still scrolls it once
 * the whole map shows. Returns the clean-up.
 */
export function keepWheel(svg: SVGSVGElement, enabled: () => boolean = () => true): () => void {
  const onWheel = (event: WheelEvent) => {
    if (enabled() && (event.ctrlKey || event.deltaY < 0)) event.preventDefault();
  };
  svg.addEventListener('wheel', onWheel, { passive: false });
  return () => svg.removeEventListener('wheel', onWheel);
}

/**
 * `view` within the zoom and pan limits. zoom.transform() skips the limits that
 * gestures get, so views set from code go through this.
 */
function clampView(behavior: Behavior, view: ZoomTransform, extent: MapBounds): ZoomTransform {
  const [min, max] = behavior.scaleExtent();
  const k = Math.min(max, Math.max(min, view.k));
  // Keeps the middle of the view in the middle when the zoom is clamped.
  const middle = view.invert(middleOf(extent));
  return behavior.constrain()(centeredOn(middle, k, extent), extent, behavior.translateExtent());
}

/**
 * The view for the next question, from the one the last question ended on (ADR 0062): zoomed
 * out to at most `NEXT_QUESTION_ZOOM` times the home view, round the same place. It depends
 * only on where the player was looking, so it never tells where the next country is.
 * `roams`: the home view is only a part of the world that is asked about (ADR 0087), so the
 * map stays where the player had dragged it to.
 */
export function nextQuestionView(
  last: ZoomTransform,
  home: ZoomTransform,
  extent: MapBounds,
  around = MAP_WIDTH,
  roams = false,
): ZoomTransform {
  if (last.k <= home.k && !roams) return home;
  const k = Math.max(home.k, Math.min(last.k, home.k * NEXT_QUESTION_ZOOM));
  const [topLeft, bottomRight] = extent;
  const [left, top] = home.invert(topLeft);
  const [right, bottom] = home.invert(bottomRight);
  const [lastX, lastY] = last.invert(middleOf(extent));
  const x = nearestX(lastX, (left + right) / 2, around);
  // Within what the home view shows, so a region stays in view. The whole world has no sides.
  const halfWidth = (right - left) * (home.k / k) * 0.5;
  const halfHeight = (bottom - top) * (home.k / k) * 0.5;
  const within = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
  const goesRound = roams || right - left >= around - 1;
  return centeredOn(
    [
      goesRound ? x : within(x, left + halfWidth, right - halfWidth),
      within(lastY, top + halfHeight, bottom - halfHeight),
    ],
    k,
    extent,
  );
}

/** `view` moved sideways by `dx` viewBox units. */
const movedBy = (view: ZoomTransform, dx: number) =>
  zoomIdentity.translate(view.x + dx, view.y).scale(view.k);

/** `view` on the copy of the map nearest to what `current` shows: the short way there. */
const nearestView = (view: ZoomTransform, current: ZoomTransform, around: number) =>
  movedBy(view, shiftTowards(view, current, MAP_WIDTH / 2, around));

/** Whether two views show the same, on whichever copy of the map. */
function sameView(a: ZoomTransform, b: ZoomTransform, around: number) {
  const { x, y, k } = nearestView(a, b, around);
  return Math.abs(k - b.k) < 1e-6 && Math.abs(x - b.x) < 1e-3 && Math.abs(y - b.y) < 1e-3;
}

/**
 * Zoom and pan for an SVG map (wheel, drag, pinch, plus the returned controls), using
 * d3-zoom (ADR 0004). The transform is written straight to `layerRef`'s `transform`
 * attribute, so React does not re-render while the player pans. A drag never fires
 * `click` on the shapes, so dragging across a country does not answer the question.
 */
export function useMapZoom(
  svgRef: RefObject<SVGSVGElement | null>,
  layerRef: RefObject<SVGGElement | null>,
  {
    mapKey = 'world',
    width,
    height,
    around = MAP_WIDTH,
    fixed = false,
    initialView,
    home,
    roams = false,
    onZoom,
    onZoomStart,
    onZoomEnd,
  }: MapZoomOptions,
): MapZoomControls {
  const behaviorRef = useRef<Behavior | null>(null);
  // Only the view a map starts with; changing it later does nothing.
  const initialViewRef = useRef(initialView);
  // Where a `'return'` starts; kept, so StrictMode's second setup starts there too.
  const returnFromRef = useRef<ZoomTransform | null>(null);
  const pixelsPerUnitRef = useRef(0);
  // Where a running zoom animation is heading; null when none is running.
  const pendingRef = useRef<ZoomTransform | null>(null);
  const onZoomRef = useRef(onZoom);
  const onZoomStartRef = useRef(onZoomStart);
  const onZoomEndRef = useRef(onZoomEnd);
  // What the map shows at zoom 1 (visibleExtent) and its home view there, set by `measure`.
  const extentRef = useRef<MapBounds>([
    [0, 0],
    [width, height],
  ]);
  const homeViewRef = useRef<ZoomTransform>(zoomIdentity);
  const coveredRef = useRef(NOTHING_COVERED);
  // What was last brought into view, until the map is moved again: a frame of a new shape (a
  // phone's keyboard opens) keeps it in view.
  const revealedRef = useRef<MapBounds | null>(null);
  const revealAgainRef = useRef<() => void>(undefined);
  const measureNowRef = useRef<() => void>(undefined);
  // A ref, so a new array with the same bounds does not set up the zoom again.
  const homeRef = useRef(home);
  // Declared before the setup effect below, so it runs first.
  useLayoutEffect(() => {
    onZoomRef.current = onZoom;
    onZoomStartRef.current = onZoomStart;
    onZoomEndRef.current = onZoomEnd;
    homeRef.current = home;
  });

  // A layout effect: the restored view must be in place before the first paint, or the
  // whole world flashes up for a frame at the start of every question.
  useLayoutEffect(() => {
    const svg = svgRef.current;
    const layer = layerRef.current;
    if (!svg || !layer) return;

    const behavior = zoom<SVGSVGElement, unknown>();
    const within = behavior.constrain();
    behavior
      .extent(() => extentRef.current)
      // No end sideways: the map goes round (ADR 0043).
      .translateExtent([
        [-Infinity, 0],
        [Infinity, height],
      ])
      // Its ends may be dragged as far as the cards over the map, never to stay under them.
      .constrain((view, _, ends) =>
        within(view, freeExtent(extentRef, coveredRef, pixelsPerUnitRef), ends),
      )
      .scaleExtent([1, MAX_ZOOM])
      .clickDistance(CLICK_DISTANCE)
      .tapDistance(TAP_DISTANCE)
      .filter((event) => !fixed && acceptsGesture(event))
      .wheelDelta(wheelDelta)
      .on(
        'zoom',
        ({ transform, sourceEvent }: { transform: ZoomTransform; sourceEvent: Event | null }) => {
          // The grabbing hand only while the map is really being dragged (not on a
          // press, which may be a click, nor on the wheel).
          if (sourceEvent && PAN_EVENTS.has(sourceEvent.type))
            svg.setAttribute(PANNING_ATTRIBUTE, '');
          // Drawn on the first copy of the map, wherever the dragging has got to.
          const shown = onFirstCopy(transform);
          layer.setAttribute('transform', shown.toString());
          // During an animation, keep remembering its end view (set in moveTo), so a map
          // that unmounts halfway (the next question) does not restore an in-between view.
          if (!pendingRef.current) {
            remembered.set(mapKey, {
              view: transform,
              home: sameView(transform, homeViewRef.current, around),
            });
          }
          report(shown);
        },
      )
      .on('start.report', ({ sourceEvent }: { sourceEvent: Event | null }) => {
        if (sourceEvent) revealedRef.current = null;
        onZoomStartRef.current?.();
      })
      .on('end.cursor', () => svg.removeAttribute(PANNING_ATTRIBUTE))
      .on('end.report', () => onZoomEndRef.current?.());

    /** `view` as drawn: the same picture, starting on the first copy of the map. */
    const onFirstCopy = (view: ZoomTransform) => {
      const [[left], [right]] = extentRef.current;
      return movedBy(view, shiftToFirstCopy(view, left, right, around));
    };
    const report = (transform: ZoomTransform) =>
      onZoomRef.current?.({
        k: transform.k,
        transform,
        extent: extentRef.current,
        pixelsPerUnit: pixelsPerUnitRef.current,
        homeK: homeViewRef.current.k,
        deepest: transform.k >= behavior.scaleExtent()[1] * 0.999,
      });

    // Alaska in its box is under no card.
    const cards = fixed ? [] : cardsOverMap();
    const measureCards = () => {
      if (cards.length === 0) return;
      coveredRef.current = coveredBy(cards, svg.getBoundingClientRect());
      // The zoom buttons stand above the card at the map's foot (WorldMap.css).
      svg.parentElement?.style.setProperty('--covered', `${coveredRef.current.bottom}px`);
    };
    // The SVG keeps its aspect ratio ("meet"), so the smaller of the two scales applies.
    let size = { width: 0, height: 0 };
    const measure = () => {
      const { width: w, height: h } = svg.getBoundingClientRect();
      size = { width: w, height: h };
      const pixelsPerUnit = Math.min(w / width, h / height) || 0;
      pixelsPerUnitRef.current = pixelsPerUnit;
      extentRef.current = visibleExtent({ width: w, height: h }, width, height);
      measureCards();
      const [[left], [right]] = extentRef.current;
      if (around === Infinity) {
        // It has edges: no further than what shows zoomed all the way out.
        behavior.translateExtent(extentRef.current);
        behavior.scaleExtent([1, fixed ? 1 : flatMaxZoom(pixelsPerUnit)]);
      } else {
        // Never more than one world across: no country is in view twice (ADR 0043).
        behavior.scaleExtent([(right - left) / width, maxZoomFor(pixelsPerUnit)]);
      }
      const free = freeExtent(extentRef, coveredRef, pixelsPerUnitRef);
      homeViewRef.current = clampView(behavior, viewOf(homeRef.current, free), free);
    };
    measure();
    measureNowRef.current = () => {
      const { width: w, height: h } = svg.getBoundingClientRect();
      if (w === size.width && h === size.height) measureCards();
      else measure();
    };

    const selection = select(svg);
    // No double-click zoom: its first click would already have answered the question.
    selection.call(behavior).on('dblclick.zoom', null);
    const letWheelGo = keepWheel(svg, () => !fixed);
    const last = remembered.get(mapKey);
    if (initialViewRef.current === 'return' && last && !last.home) {
      returnFromRef.current ??= last.view;
    }
    behavior.transform(
      selection,
      returnFromRef.current
        ? clampView(
            behavior,
            returnFromRef.current,
            freeExtent(extentRef, coveredRef, pixelsPerUnitRef),
          )
        : homeViewRef.current,
    );
    behaviorRef.current = behavior;

    // jsdom has no ResizeObserver; the map size is unknown there anyway.
    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(() => {
            const oldHome = homeViewRef.current;
            measure();
            // A frame of a new shape (the window, a phone turned round): the home view is
            // fitted to it again; a view the player chose only stays within its limits.
            const view = pendingRef.current ?? zoomTransform(svg);
            const next =
              // With a country to keep in view, as close as it was: the keyboard goes again.
              !revealedRef.current && sameView(view, oldHome, around)
                ? homeViewRef.current
                : clampView(behavior, view, freeExtent(extentRef, coveredRef, pixelsPerUnitRef));
            if (!sameView(view, next, around)) {
              selection.interrupt();
              pendingRef.current = null;
              behavior.transform(selection, next);
            }
            report(onFirstCopy(zoomTransform(svg)));
            revealAgainRef.current?.();
          })
        : null;
    observer?.observe(svg);
    // A card that comes or goes moves nothing by itself; the next move keeps clear of it.
    const cardObserver =
      observer && cards.length > 0 ? new ResizeObserver(() => measureCards()) : null;
    for (const card of cards) cardObserver?.observe(card);

    return () => {
      observer?.disconnect();
      cardObserver?.disconnect();
      letWheelGo();
      selection.interrupt().on('.zoom', null);
      behaviorRef.current = null;
    };
  }, [svgRef, layerRef, mapKey, width, height, around, fixed]);

  const controls = useMemo((): MapZoomControls => {
    const free = () => freeExtent(extentRef, coveredRef, pixelsPerUnitRef);
    /** Moves to the view `next` computes from the current one, animated if allowed. */
    const moveTo = (
      next: (current: ZoomTransform) => ZoomTransform | null,
      durationMs = ANIMATION_MS,
    ) => {
      const svg = svgRef.current;
      const behavior = behaviorRef.current;
      if (!svg || !behavior || fixed) return;
      revealedRef.current = null;
      // A card, or another size, may have come with what is to be brought into view.
      measureNowRef.current?.();
      // Start from where a running animation is going, so pressing + three times
      // quickly zooms 2 × 2 × 2, not by whatever the animation had reached.
      const target = next(pendingRef.current ?? zoomTransform(svg));
      if (!target) return;
      const constrained = nearestView(
        clampView(behavior, target, free()),
        zoomTransform(svg),
        around,
      );
      const selection = select(svg);
      if (!motionEnabled()) {
        pendingRef.current = null;
        behavior.transform(selection, constrained);
        return;
      }
      pendingRef.current = constrained;
      remembered.set(mapKey, {
        view: constrained,
        home: sameView(constrained, homeViewRef.current, around),
      });
      // Ends, or is cut short by a gesture, a newer animation or unmounting.
      const settle = () => {
        if (pendingRef.current === constrained) pendingRef.current = null;
      };
      const transition = selection
        .transition()
        .duration(durationMs)
        .on('end.pending', settle)
        .on('interrupt.pending', settle);
      behavior.transform(transition, constrained);
    };

    /** Zooms by `factor`, keeping the middle of the map where it is (moveTo clamps). */
    const zoomBy = (factor: number) =>
      moveTo((t) => centeredOn(t.invert(middleOf(free())), t.k * factor, free()));

    const reveal = (bounds: MapBounds) => {
      moveTo((t) => {
        const [middle] = t.invert(middleOf(free()));
        const [[x0, y0], [x1, y1]] = nearestBounds(bounds, middle, around);
        const [topLeft, bottomRight] = free();
        const [left, top] = t.invert(topLeft);
        const [right, bottom] = t.invert(bottomRight);
        if (x0 >= left && y0 >= top && x1 <= right && y1 <= bottom) return null;

        const fitted = viewOf(padded(bounds), free());
        // Never zoom in: keep the current zoom if the bounds fit at it.
        if (fitted.k <= t.k) return fitted;
        return centeredOn([(x0 + x1) / 2, (y0 + y1) / 2], t.k, free());
      });
      revealedRef.current = bounds;
    };

    return {
      zoomIn: () => zoomBy(BUTTON_ZOOM_STEP),
      zoomOut: () => zoomBy(1 / BUTTON_ZOOM_STEP),
      reset: () =>
        moveTo(() => {
          // The home may have changed since it was measured.
          homeViewRef.current = clampView(
            behaviorRef.current!,
            viewOf(homeRef.current, free()),
            free(),
          );
          return homeViewRef.current;
        }),
      nextQuestion: () =>
        moveTo(
          (t) => nextQuestionView(t, homeViewRef.current, free(), around, roams),
          NEXT_QUESTION_MS,
        ),
      reveal,
      nudge: (bounds) =>
        moveTo((t) => {
          const [middleX, middleY] = t.invert(middleOf(free()));
          const [[x0, y0], [x1, y1]] = nearestBounds(bounds, middleX, around);
          const [topLeft, bottomRight] = free();
          const [left, top] = t.invert(topLeft);
          const [right, bottom] = t.invert(bottomRight);
          const dx = nudgeBy(x0, x1, left, right);
          const dy = nudgeBy(y0, y1, top, bottom);
          if (dx === 0 && dy === 0) return null;
          return centeredOn([middleX + dx, middleY + dy], t.k, free());
        }),
      zoomTo: (bounds, pxPerUnit) =>
        moveTo((t) => {
          const fitted = viewOf(padded(bounds), free());
          const wanted = Math.min(fitted.k, pxPerUnit / (pixelsPerUnitRef.current || 1));
          const k = Math.max(t.k * MIN_CLOSER_LOOK, wanted);
          return centeredOn(middleOf(bounds), k, free());
        }),
    };
  }, [svgRef, mapKey, around, fixed, roams]);

  useLayoutEffect(() => {
    revealAgainRef.current = () => {
      if (revealedRef.current) controls.reveal(revealedRef.current);
    };
  }, [controls]);

  // After the map has been drawn where the last question left it: zoom out (ADR 0062).
  useEffect(() => {
    if (returnFromRef.current) controls.nextQuestion();
  }, [controls]);

  return controls;
}
