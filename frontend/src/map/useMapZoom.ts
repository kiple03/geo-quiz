import { select } from 'd3-selection';
import 'd3-transition'; // adds selection.transition(), used for animated zooms
import { zoom, zoomIdentity, zoomTransform, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import type { MapBounds } from './geometry';
import { motionEnabled } from '../settings/motion';

/**
 * How far in the map can be zoomed on a desktop-sized map, as a multiple of the
 * full-map view (ADR 0004). Deep enough that the tiniest neighbours (the two halves of
 * Saint Martin) can be told apart.
 */
export const MAX_ZOOM = 32;

/**
 * Screen pixels per map unit that `MAX_ZOOM` is meant for: a map about 1150 px wide.
 * Smaller maps (phones) may zoom further, so the deepest zoom shows the same detail on
 * every screen.
 */
const REFERENCE_PIXELS_PER_UNIT = 1.15;

/** The deepest zoom for a map drawn at `pixelsPerUnit`; 0 means "size unknown". */
export function maxZoomFor(pixelsPerUnit: number): number {
  if (pixelsPerUnit <= 0) return MAX_ZOOM;
  return MAX_ZOOM * Math.max(1, REFERENCE_PIXELS_PER_UNIT / pixelsPerUnit);
}

/** How much one press of the +/− buttons zooms. */
const BUTTON_ZOOM_STEP = 2;

/** Pointer movement (in px) after which a press counts as a drag, not a click. */
const CLICK_DISTANCE = 4;
const TAP_DISTANCE = 10;

/** Space kept around bounds that are moved into view, as a share of their size. */
const REVEAL_PADDING = 0.25;

const ANIMATION_MS = 300;

/**
 * Set on the SVG while the player drags the map (the grabbing cursor). An attribute, not a
 * class: React owns the SVG's class.
 */
export const PANNING_ATTRIBUTE = 'data-panning';
const PAN_EVENTS = new Set(['mousemove', 'touchmove']);

/**
 * Where the map was last looking. Modes remount their map for every question, so the
 * view is kept here and restored with `initialView: 'previous'`. Only one map is shown
 * at a time, so one remembered view is enough.
 */
let rememberedView: ZoomTransform = zoomIdentity;
/** Whether that view was the home view: then the next map starts on its own home view. */
let rememberedHome = true;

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
}

/** What the map shows right now. */
export interface MapView {
  /** Zoom level, 1 = the whole map. */
  k: number;
  /** Screen pixels per map unit at zoom 1; 0 when the size is unknown (e.g. in jsdom). */
  pixelsPerUnit: number;
}

export interface MapZoomOptions {
  /** Size of the map's viewBox. */
  width: number;
  height: number;
  /**
   * `'previous'` restores the last view of any map; `'home'` starts on the home view
   * (`home`, or the whole map).
   */
  initialView: 'home' | 'previous';
  /**
   * What the map starts on and `reset()` returns to, e.g. a region; the whole map if
   * omitted. The player can still zoom out to the whole map.
   */
  home?: MapBounds;
  /** Called on every change (including each animation frame) and on resize. */
  onZoom?: (view: MapView) => void;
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

/** The view at zoom `k`, with map point `[x, y]` in the middle of the viewBox. */
function centeredOn([x, y]: [number, number], k: number, width: number, height: number) {
  return zoomIdentity
    .translate(width / 2, height / 2)
    .scale(k)
    .translate(-x, -y);
}

/**
 * The view that fits `bounds` into the visible `extent` (as large as they fit, centered),
 * or the whole map without bounds. Not yet clamped to the zoom and pan limits.
 */
function viewOf(
  bounds: MapBounds | undefined,
  extent: MapBounds,
  width: number,
  height: number,
): ZoomTransform {
  if (!bounds) return zoomIdentity;
  const [[x0, y0], [x1, y1]] = bounds;
  const [[left, top], [right, bottom]] = extent;
  const k = Math.min(
    (right - left) / Math.max(x1 - x0, 1e-9),
    (bottom - top) / Math.max(y1 - y0, 1e-9),
  );
  return centeredOn([(x0 + x1) / 2, (y0 + y1) / 2], k, width, height);
}

/**
 * d3-zoom's default filter (no right-click, no ctrl+drag), plus: ignore events without a
 * window. Browsers always set `view`; synthetic events (e.g. user-event in jsdom) may
 * not, and d3-zoom needs it on mousedown.
 */
function acceptsGesture(event: MouseEvent | WheelEvent | TouchEvent): boolean {
  const isWheel = event.type === 'wheel';
  const button = 'button' in event ? event.button : 0;
  return (!event.ctrlKey || isWheel) && !button && event.view != null;
}

/**
 * `view` within the zoom and pan limits. zoom.transform() skips the limits that
 * gestures get, so views set from code go through this.
 */
function clampView(
  behavior: Behavior,
  view: ZoomTransform,
  extent: MapBounds,
  width: number,
  height: number,
): ZoomTransform {
  const [min, max] = behavior.scaleExtent();
  const k = Math.min(max, Math.max(min, view.k));
  // Keeps the middle of the view in the middle when the zoom is clamped.
  const middle = view.invert([width / 2, height / 2]);
  return behavior.constrain()(centeredOn(middle, k, width, height), extent, [
    [0, 0],
    [width, height],
  ]);
}

const sameView = (a: ZoomTransform, b: ZoomTransform) =>
  Math.abs(a.k - b.k) < 1e-6 && Math.abs(a.x - b.x) < 1e-3 && Math.abs(a.y - b.y) < 1e-3;

/**
 * Zoom and pan for an SVG map (wheel, drag, pinch, plus the returned controls), using
 * d3-zoom (ADR 0004). The transform is written straight to `layerRef`'s `transform`
 * attribute, so React does not re-render while the player pans. A drag never fires
 * `click` on the shapes, so dragging across a country does not answer the question.
 */
export function useMapZoom(
  svgRef: RefObject<SVGSVGElement | null>,
  layerRef: RefObject<SVGGElement | null>,
  { width, height, initialView, home, onZoom }: MapZoomOptions,
): MapZoomControls {
  const behaviorRef = useRef<Behavior | null>(null);
  // Only the view a map starts with; changing it later does nothing.
  const initialViewRef = useRef(initialView);
  // Where a running zoom animation is heading; null when none is running.
  const pendingRef = useRef<ZoomTransform | null>(null);
  const onZoomRef = useRef(onZoom);
  // What the map shows at zoom 1 (visibleExtent) and its home view there, set by `measure`.
  const extentRef = useRef<MapBounds>([
    [0, 0],
    [width, height],
  ]);
  const homeViewRef = useRef<ZoomTransform>(zoomIdentity);
  // A ref, so a new array with the same bounds does not set up the zoom again.
  const homeRef = useRef(home);
  // Declared before the setup effect below, so it runs first.
  useLayoutEffect(() => {
    onZoomRef.current = onZoom;
    homeRef.current = home;
  });

  // A layout effect: the restored view must be in place before the first paint, or the
  // whole world flashes up for a frame at the start of every question.
  useLayoutEffect(() => {
    const svg = svgRef.current;
    const layer = layerRef.current;
    if (!svg || !layer) return;

    let pixelsPerUnit = 0;
    const behavior = zoom<SVGSVGElement, unknown>()
      .extent(() => extentRef.current)
      .translateExtent([
        [0, 0],
        [width, height],
      ])
      .scaleExtent([1, MAX_ZOOM])
      .clickDistance(CLICK_DISTANCE)
      .tapDistance(TAP_DISTANCE)
      .filter(acceptsGesture)
      .on(
        'zoom',
        ({ transform, sourceEvent }: { transform: ZoomTransform; sourceEvent: Event | null }) => {
          // The grabbing hand only while the map is really being dragged (not on a
          // press, which may be a click, nor on the wheel).
          if (sourceEvent && PAN_EVENTS.has(sourceEvent.type))
            svg.setAttribute(PANNING_ATTRIBUTE, '');
          layer.setAttribute('transform', transform.toString());
          // During an animation, keep remembering its end view (set in moveTo), so a map
          // that unmounts halfway (the next question) does not restore an in-between view.
          if (!pendingRef.current) {
            rememberedView = transform;
            rememberedHome = sameView(transform, homeViewRef.current);
          }
          onZoomRef.current?.({ k: transform.k, pixelsPerUnit });
        },
      )
      .on('end.cursor', () => svg.removeAttribute(PANNING_ATTRIBUTE));

    // The SVG keeps its aspect ratio ("meet"), so the smaller of the two scales applies.
    const measure = () => {
      const { width: w, height: h } = svg.getBoundingClientRect();
      pixelsPerUnit = Math.min(w / width, h / height) || 0;
      behavior.scaleExtent([1, maxZoomFor(pixelsPerUnit)]);
      extentRef.current = visibleExtent({ width: w, height: h }, width, height);
      homeViewRef.current = clampView(
        behavior,
        viewOf(homeRef.current, extentRef.current, width, height),
        extentRef.current,
        width,
        height,
      );
    };
    measure();

    const selection = select(svg);
    // No double-click zoom: its first click would already have answered the question.
    selection.call(behavior).on('dblclick.zoom', null);
    const start =
      initialViewRef.current === 'previous' && !rememberedHome
        ? clampView(behavior, rememberedView, extentRef.current, width, height)
        : homeViewRef.current;
    behavior.transform(selection, start);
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
            const next = sameView(view, oldHome)
              ? homeViewRef.current
              : clampView(behavior, view, extentRef.current, width, height);
            if (!sameView(view, next)) {
              selection.interrupt();
              pendingRef.current = null;
              behavior.transform(selection, next);
            }
            onZoomRef.current?.({ k: zoomTransform(svg).k, pixelsPerUnit });
          })
        : null;
    observer?.observe(svg);

    return () => {
      observer?.disconnect();
      selection.interrupt().on('.zoom', null);
      behaviorRef.current = null;
    };
  }, [svgRef, layerRef, width, height]);

  return useMemo(() => {
    /** Moves to the view `next` computes from the current one, animated if allowed. */
    const moveTo = (next: (current: ZoomTransform) => ZoomTransform | null) => {
      const svg = svgRef.current;
      const behavior = behaviorRef.current;
      if (!svg || !behavior) return;
      // Start from where a running animation is going, so pressing + three times
      // quickly zooms 2 × 2 × 2, not by whatever the animation had reached.
      const target = next(pendingRef.current ?? zoomTransform(svg));
      if (!target) return;
      const constrained = clampView(behavior, target, extentRef.current, width, height);
      const selection = select(svg);
      if (!motionEnabled()) {
        pendingRef.current = null;
        behavior.transform(selection, constrained);
        return;
      }
      pendingRef.current = constrained;
      rememberedView = constrained;
      rememberedHome = sameView(constrained, homeViewRef.current);
      // Ends, or is cut short by a gesture, a newer animation or unmounting.
      const settle = () => {
        if (pendingRef.current === constrained) pendingRef.current = null;
      };
      const transition = selection
        .transition()
        .duration(ANIMATION_MS)
        .on('end.pending', settle)
        .on('interrupt.pending', settle);
      behavior.transform(transition, constrained);
    };

    /** Zooms by `factor`, keeping the middle of the map where it is (moveTo clamps). */
    const zoomBy = (factor: number) =>
      moveTo((t) => centeredOn(t.invert([width / 2, height / 2]), t.k * factor, width, height));

    return {
      zoomIn: () => zoomBy(BUTTON_ZOOM_STEP),
      zoomOut: () => zoomBy(1 / BUTTON_ZOOM_STEP),
      reset: () => moveTo(() => homeViewRef.current),
      reveal: ([[x0, y0], [x1, y1]]) =>
        moveTo((t) => {
          const [topLeft, bottomRight] = extentRef.current;
          const [left, top] = t.invert(topLeft);
          const [right, bottom] = t.invert(bottomRight);
          if (x0 >= left && y0 >= top && x1 <= right && y1 <= bottom) return null;

          const padX = (x1 - x0) * REVEAL_PADDING;
          const padY = (y1 - y0) * REVEAL_PADDING;
          const fitted = viewOf(
            [
              [x0 - padX, y0 - padY],
              [x1 + padX, y1 + padY],
            ],
            extentRef.current,
            width,
            height,
          );
          // Never zoom in: keep the current zoom if the bounds fit at it.
          if (fitted.k <= t.k) return fitted;
          return centeredOn([(x0 + x1) / 2, (y0 + y1) / 2], t.k, width, height);
        }),
    };
  }, [svgRef, width, height]);
}
