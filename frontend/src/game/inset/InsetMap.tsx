import { memo, useId, useLayoutEffect, useMemo, useRef } from 'react';
import type { WorldTopology } from '../../data/types';
import {
  getMapGeometry,
  partBoundsAt,
  toMapPoint,
  type GeoBox,
  type MapBounds,
} from '../../map/geometry';
import DegreeFrame from '../../ui/DegreeFrame';
import { useBoxSize, type BoxSize } from '../../ui/useBoxSize';
import { regionArea, restView, targetView, toInset, type InsetView } from './insetView';
import './InsetMap.css';

/** Below this size (px) an answered country gets a ring round it, so it can be found. */
const RING_BELOW = 20;
/** Kept between the capital's name and the map's edge, px. */
const NAME_MARGIN = 6;
/** The ring's radius, px. */
const RING_RADIUS = 12;

interface InsetMapProps {
  world: WorldTopology;
  /** The round's area in degrees (`regionsFrame`); undefined for the whole world. */
  frame: GeoBox | undefined;
  /** The country asked. */
  targetId: string;
  /** How the question was answered; undefined while asking. */
  answer: 'right' | 'wrong' | undefined;
  /** In capital games: the capital to mark once answered, with where it is. */
  capital?: { name: string; lonLat: [number, number] };
  /** Under the map, e.g. "Vaduz, capital of Liechtenstein". */
  caption: string;
}

/**
 * The inset map beside a capital or flag question (ADR 0018, Inset map): the round's
 * area in a degree-bar frame. After an answer it glides to the country, green or
 * red-hatched, with the capital marked in capital games and a ring round countries too
 * small to see; for the next question it glides back. Before the answer it shows the
 * area only, never the answer.
 *
 * The glide is a CSS transition of one group's transform, so the map is built once per
 * size: answers and questions only change the transform and the marks. A new width (a
 * window resized) jumps straight to the current view, as does the animation setting
 * turned off (index.css); a new height alone keeps gliding, to the new place. In
 * capital games it zooms to the part with the capital. Decorative: the feedback
 * sentence says the same in words.
 */
function InsetMap({ world, frame, targetId, answer, capital, caption }: InsetMapProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<SVGGElement>(null);
  const size = useBoxSize(boxRef);
  const hatchId = `${useId()}-hatch`;

  const geometry = getMapGeometry(world);
  const area = useMemo(() => regionArea(world, frame), [world, frame]);
  const shape = useMemo(() => geometry.shapes.find((s) => s.id === targetId), [geometry, targetId]);

  // Where the inset zooms to: the largest part, never the box round all the parts (France's
  // would be in the Atlantic); in capital games the part with the capital, and the
  // capital itself, so its mark is always in view (Kiribati's South Tarawa).
  const capitalLon = capital?.lonLat[0];
  const capitalLat = capital?.lonLat[1];
  const target = useMemo((): MapBounds | undefined => {
    if (!shape) return undefined;
    if (capitalLon === undefined || capitalLat === undefined) return shape.labelBounds;
    const lonLat: [number, number] = [capitalLon, capitalLat];
    const part = partBoundsAt(world, targetId, lonLat) ?? shape.labelBounds;
    const point = toMapPoint(world, lonLat);
    if (!point) return part;
    const [[x0, y0], [x1, y1]] = part;
    return [
      [Math.min(x0, point[0]), Math.min(y0, point[1])],
      [Math.max(x1, point[0]), Math.max(y1, point[1])],
    ];
  }, [world, shape, targetId, capitalLon, capitalLat]);

  const ready = size !== null && size.width > 0 && size.height > 0;
  let view: InsetView | null = null;
  if (ready) {
    view = answer && target ? targetView(size, area, target) : restView(size, area);
  }

  // The transform is set here rather than through React, so a new width can skip the
  // transition: only answers and questions glide. A new height alone (the question
  // column growing as feedback wraps) keeps the glide going, to the new place.
  const lastSize = useRef<BoxSize | null>(null);
  const transform = view ? `translate(${view.x}px, ${view.y}px) scale(${view.k})` : '';
  useLayoutEffect(() => {
    const group = zoomRef.current;
    if (!group || !transform) return;
    const resized = lastSize.current === null || lastSize.current.width !== size?.width;
    lastSize.current = size;
    if (resized) {
      group.style.transition = 'none';
      group.style.transform = transform;
      group.getBoundingClientRect(); // apply it before the transition comes back
      group.style.transition = '';
    } else {
      group.style.transform = transform;
    }
  }, [transform, size]);

  // Marks in px at the zoomed view, outside the zoomed group, so they keep their size.
  let ring: [number, number] | null = null;
  let capitalAt: [number, number] | null = null;
  if (view && answer && shape && target) {
    const [[x0, y0], [x1, y1]] = target;
    if (Math.max(x1 - x0, y1 - y0) * view.k < RING_BELOW) {
      ring = toInset(view, [(x0 + x1) / 2, (y0 + y1) / 2]);
    }
  }
  if (view && answer && capital) {
    const point = toMapPoint(world, capital.lonLat);
    if (point) capitalAt = toInset(view, point);
  }
  const labelLeft = capitalAt !== null && size !== null && capitalAt[0] > size.width * 0.62;
  const nameGap = ring ? RING_RADIUS + 4 : 11;

  // A long name ("City of San Marino") on a narrow inset runs off it: then it goes on the
  // mark's other side, or where neither has room, above it, kept inside the map.
  const nameRef = useRef<SVGTextElement>(null);
  const markX = capitalAt?.[0];
  const insetWidth = size?.width;
  useLayoutEffect(() => {
    const name = nameRef.current;
    if (!name || markX === undefined || insetWidth === undefined) return;
    // jsdom can't measure text.
    if (typeof name.getComputedTextLength !== 'function') return;
    const width = name.getComputedTextLength();
    const right = insetWidth - markX - NAME_MARGIN;
    const left = markX - NAME_MARGIN;
    const need = width + nameGap;
    let x = labelLeft ? -need : nameGap;
    let y = 5;
    if (labelLeft ? need > left : need > right) {
      if (need <= (labelLeft ? right : left)) {
        x = labelLeft ? nameGap : -need;
      } else {
        x = Math.max(-left, Math.min(-width / 2, right - width));
        y = -nameGap - 4;
      }
    }
    name.setAttribute('text-anchor', 'start');
    name.setAttribute('x', String(x));
    name.setAttribute('y', String(y));
  });

  return (
    <figure className="inset-map" aria-hidden="true">
      <DegreeFrame className="inset-map-frame">
        <div ref={boxRef} className="inset-map-box">
          {ready && view && (
            <svg
              className="inset-map-svg"
              width={size.width}
              height={size.height}
              viewBox={`0 0 ${size.width} ${size.height}`}
              focusable="false"
            >
              <defs>
                {/* Drawn in map units inside the zoomed group: scaled back to px. */}
                <pattern
                  id={hatchId}
                  patternUnits="userSpaceOnUse"
                  width="5"
                  height="5"
                  patternTransform={`rotate(45) scale(${1 / view.k})`}
                >
                  <rect className="inset-map-hatch-ground" width="5" height="5" />
                  <rect className="inset-map-hatch-line" width="1.4" height="5" />
                </pattern>
              </defs>
              <rect className="inset-map-water" width={size.width} height={size.height} />
              <g ref={zoomRef} className="inset-map-zoom">
                <Land world={world} />
                {answer && shape && (
                  <path
                    key={`${targetId}-${answer}`}
                    className={`inset-map-answer inset-map-answer--${answer}`}
                    d={shape.d}
                    fill={answer === 'wrong' ? `url(#${hatchId})` : undefined}
                  />
                )}
              </g>
              {answer && (
                // A new question is a new key, so the marks fade in again after the glide.
                <g key={targetId} className="inset-map-marks">
                  {ring && (
                    <circle
                      className={`inset-map-ring inset-map-ring--${answer}`}
                      cx={ring[0]}
                      cy={ring[1]}
                      r={RING_RADIUS}
                    />
                  )}
                  {capital && capitalAt && (
                    <g transform={`translate(${capitalAt[0]}, ${capitalAt[1]})`}>
                      <circle className="inset-map-capital" r={6} />
                      <circle className="inset-map-capital-dot" r={2.4} />
                      <text
                        ref={nameRef}
                        className="inset-map-capital-name"
                        x={(labelLeft ? -1 : 1) * nameGap}
                        y={5}
                        textAnchor={labelLeft ? 'end' : 'start'}
                      >
                        {capital.name}
                      </text>
                    </g>
                  )}
                </g>
              )}
            </svg>
          )}
        </div>
      </DegreeFrame>
      <figcaption className="inset-map-caption note">{caption}</figcaption>
    </figure>
  );
}

/** Every shape, in map units: drawn once per world, whatever is asked. */
const Land = memo(function Land({ world }: { world: WorldTopology }) {
  const { shapes } = getMapGeometry(world);
  return (
    <g className="inset-map-land">
      {shapes.map((shape) => (
        <path key={shape.id} d={shape.d} />
      ))}
    </g>
  );
});

export default InsetMap;
