import { select } from 'd3-selection';
import 'd3-transition'; // adds selection.transition(), used for the glides
import { zoom, zoomIdentity, zoomTransform, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { MAP_HEIGHT, WORLD_VIEW } from '../../map/geometry';
import { shiftToFirstCopy, shiftTowards } from '../../map/wrap';
import {
  acceptsGesture,
  BUTTON_ZOOM_STEP,
  CLICK_DISTANCE,
  DEEPEST_PIXELS_PER_UNIT,
  PANNING_ATTRIBUTE,
  TAP_DISTANCE,
  keepWheel,
  wheelDelta,
} from '../../map/useMapZoom';
import { motionEnabled } from '../../settings/motion';
import type { BoxSize } from '../../ui/useBoxSize';
import { restView, type InsetView } from './insetView';

/** Kept free above and below the map, in map units, so Svalbard can be near the middle. */
const MARGIN = 60;
const BUTTON_MS = 300;
const PAN_EVENTS = new Set(['mousemove', 'touchmove']);

const toTransform = ({ x, y, k }: InsetView) => zoomIdentity.translate(x, y).scale(k);

const movedBy = ({ x, y, k }: InsetView, dx: number) => toTransform({ x: x + dx, y, k });

/** `view` as drawn: the same picture, starting on the first copy of the map. */
const onFirstCopy = (view: InsetView, width: number) =>
  movedBy(view, shiftToFirstCopy(view, 0, width));

export interface InsetZoom {
  /** Shows `view` at once. */
  show(view: InsetView): void;
  /** Glides to `view`: far apart, it pulls back, moves over and closes in. */
  glide(view: InsetView, ms: number, onArrived?: () => void): void;
  /** Stops a running glide where it is. */
  stop(): void;
  zoomIn(): void;
  zoomOut(): void;
  current(): InsetView;
}

interface InsetZoomOptions {
  /** The size of the map's box: the SVG's units are px. Null until measured. */
  size: BoxSize | null;
  /** Whether the player can move the map (after answering). */
  enabled: boolean;
  /**
   * Called with every view, also each frame of a glide: what is in view starts on the first
   * copy of the map and may run on into the second (ADR 0043).
   */
  onView: (view: InsetView) => void;
  /** Called when the player takes hold of the map. */
  onGrab: () => void;
  /** Called when a gesture, glide or jump starts, and when it ends. */
  onStart?: () => void;
  onEnd?: () => void;
}

/**
 * Zoom and pan of the map beside a question (ADR 0038): like the map game's
 * (`useMapZoom`: same wheel, same deepest zoom), but in px, moved by the answer's
 * sequence until the player takes over. It goes round too, and glides take the short way.
 */
export function useInsetZoom(
  svgRef: RefObject<SVGSVGElement | null>,
  options: InsetZoomOptions,
): InsetZoom {
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const behaviorRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const { size } = options;
  const ready = size !== null && size.width > 0 && size.height > 0;

  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg || !ready) return;
    const behavior = zoom<SVGSVGElement, unknown>()
      .extent(() => [
        [0, 0],
        [latest.current.size?.width ?? 1, latest.current.size?.height ?? 1],
      ])
      .translateExtent([
        [-Infinity, -MARGIN],
        [Infinity, MAP_HEIGHT + MARGIN],
      ])
      .clickDistance(CLICK_DISTANCE)
      .tapDistance(TAP_DISTANCE)
      .filter((event: MouseEvent) => latest.current.enabled && acceptsGesture(event))
      .wheelDelta(wheelDelta)
      .on('start', ({ sourceEvent }: { sourceEvent: Event | null }) => {
        latest.current.onStart?.();
        if (sourceEvent) latest.current.onGrab();
      })
      .on(
        'zoom',
        ({ transform, sourceEvent }: { transform: ZoomTransform; sourceEvent: Event | null }) => {
          if (sourceEvent && PAN_EVENTS.has(sourceEvent.type))
            svg.setAttribute(PANNING_ATTRIBUTE, '');
          latest.current.onView(onFirstCopy(transform, latest.current.size?.width ?? 1));
        },
      )
      .on('end', () => {
        svg.removeAttribute(PANNING_ATTRIBUTE);
        latest.current.onEnd?.();
      });
    const selection = select(svg);
    selection.call(behavior);
    const letWheelGo = keepWheel(svg, () => latest.current.enabled);
    behaviorRef.current = behavior;
    return () => {
      letWheelGo();
      selection.interrupt().on('.zoom', null);
      behaviorRef.current = null;
    };
  }, [svgRef, ready]);

  // Out to the whole world, in as far as the map game goes.
  useLayoutEffect(() => {
    if (!size || !ready) return;
    const whole = restView(size, WORLD_VIEW);
    behaviorRef.current?.scaleExtent([whole.k, DEEPEST_PIXELS_PER_UNIT]);
  }, [size, ready]);

  return useMemo((): InsetZoom => {
    /** `view` within the map's limits, which gestures have by themselves. */
    const limited = (behavior: ZoomBehavior<SVGSVGElement, unknown>, view: ZoomTransform) => {
      const { width, height } = latest.current.size ?? { width: 1, height: 1 };
      return behavior.constrain()(
        view,
        [
          [0, 0],
          [width, height],
        ],
        behavior.translateExtent(),
      );
    };
    const glide = (view: InsetView, ms: number, onArrived?: () => void) => {
      const [svg, behavior] = [svgRef.current, behaviorRef.current];
      if (!svg || !behavior) return;
      const selection = select(svg);
      const there = limited(behavior, toTransform(view));
      const middle = (latest.current.size?.width ?? 1) / 2;
      const to = movedBy(there, shiftTowards(there, zoomTransform(svg), middle));
      if (!motionEnabled()) {
        behavior.transform(selection.interrupt(), to);
        onArrived?.();
        return;
      }
      const transition = selection.transition().duration(ms);
      if (onArrived) transition.on('end.arrived', onArrived);
      behavior.transform(transition, to);
    };
    const zoomBy = (factor: number) => {
      const [svg, behavior] = [svgRef.current, behaviorRef.current];
      if (!svg || !behavior) return;
      const { width, height } = latest.current.size ?? { width: 1, height: 1 };
      const now = zoomTransform(svg);
      const [least, most] = behavior.scaleExtent();
      const k = Math.min(most, Math.max(least, now.k * factor));
      const [x, y] = now.invert([width / 2, height / 2]);
      glide({ x: width / 2 - k * x, y: height / 2 - k * y, k }, BUTTON_MS);
    };
    return {
      show(view) {
        const [svg, behavior] = [svgRef.current, behaviorRef.current];
        if (svg && behavior)
          behavior.transform(select(svg).interrupt(), limited(behavior, toTransform(view)));
      },
      glide,
      stop() {
        if (svgRef.current) select(svgRef.current).interrupt();
      },
      zoomIn: () => zoomBy(BUTTON_ZOOM_STEP),
      zoomOut: () => zoomBy(1 / BUTTON_ZOOM_STEP),
      current: () =>
        svgRef.current
          ? onFirstCopy(zoomTransform(svgRef.current), latest.current.size?.width ?? 1)
          : zoomIdentity,
    };
  }, [svgRef]);
}
