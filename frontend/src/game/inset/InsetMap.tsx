import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { WorldTopology } from '../../data/types';
import { countryDetail, shapeCoasts, shapeFills, type CountryDetail } from '../../map/detail';
import {
  getMapGeometry,
  MAP_WIDTH,
  partBoundsAt,
  toLonLat,
  toMapPoint,
  type GeoBox,
  type MapBounds,
} from '../../map/geometry';
import { useMapDetail } from '../../map/useMapDetail';
import { playAgain, showSecondCopy } from '../../map/cull';
import { landOf } from '../../map/paper/land';
import { usePaper } from '../../map/paper/usePaper';
import { needsSecondCopy, nearestX } from '../../map/wrap';
import ZoomButtons from '../../map/ZoomButtons';
import { useMotion } from '../../settings/motion';
import DegreeFrame from '../../ui/DegreeFrame';
import { useBoxSize, type BoxSize } from '../../ui/useBoxSize';
import type { Centre } from '../start/globeDrawing';
import InsetGlobe, { GLOBE_UNITS } from './InsetGlobe';
import { regionArea, restView, targetView, toInset, type InsetView } from './insetView';
import type { InsetMark, MarkKind } from './marks';
import { useInsetZoom } from './useInsetZoom';
import './InsetMap.css';

/** Below this size (px) an answered country gets a ring round it, so it can be found. */
const RING_BELOW = 20;
/** Kept between the capital's name and the map's edge, px. */
const NAME_MARGIN = 6;
/** The ring's radius, px. */
const RING_RADIUS = 12;

/** The flat map glides in on the answer. */
const GLIDE_MS = 1300;
/** The same in a round that goes on by itself, without the globe's turn before it. */
const QUICK_GLIDE_MS = 600;
/** After a miss: in on the country picked, a look at it, then over to the answer. */
const PICKED_GLIDE_MS = 700;
const PICKED_HOLD_MS = 550;
const ACROSS_MS = 1700;

const HATCH_OF: Record<MarkKind, InsetMark['hatch']> = {
  right: 'ok',
  reveal: 'ok',
  picked: undefined,
  'past-right': 'ok',
  'past-wrong': 'wrong',
};

/** An earlier question's country, and whether it was answered right. */
export interface PastAnswer {
  id: string;
  correct: boolean;
}

interface InsetMapProps {
  world: WorldTopology;
  /** The round's area in degrees (`regionsFrame`); undefined for the whole world. */
  frame: GeoBox | undefined;
  /** Where the globe faces for the round's area (`centreFor`). */
  centre: Centre;
  /** The country asked. */
  targetId: string;
  /** How the question was answered; undefined while asking. */
  answer: 'right' | 'wrong' | undefined;
  /** After a miss: the country answered instead, if it named one. */
  pickedId?: string;
  /** The round goes on by itself soon: the flat map comes at once, with a short glide. */
  quick?: boolean;
  /** Earlier questions' countries, which stay marked. */
  past?: readonly PastAnswer[];
  /** In capital games: the capital to mark once answered, with where it is. */
  capital?: { name: string; lonLat: [number, number] };
  /** Under the map, e.g. "Vaduz, capital of Liechtenstein". */
  caption: string;
  /** The player took hold of the map. */
  onExplore?: () => void;
}

const middleOf = ([[x0, y0], [x1, y1]]: MapBounds): [number, number] => [
  (x0 + x1) / 2,
  (y0 + y1) / 2,
];
const spanOf = ([[x0, y0], [x1, y1]]: MapBounds) => Math.max(x1 - x0, y1 - y0);

/**
 * The map beside a capital or flag question (ADR 0038). While a question is asked it is a
 * globe that turns a little and rests, never showing the answer. Answered, the globe turns
 * to the country, then the flat map takes over and glides in; after a miss first to the
 * country picked, then across to the answer. From then on the player can zoom and move it,
 * and taking hold of it stops whatever is moving. With animations off the globe stands
 * still and the map is there at once.
 *
 * The zoom is set on the elements each frame, not through React, and the marks in px
 * (capital, rings) are placed along with it. The pictures are hidden from screen readers:
 * the feedback sentence says the same in words.
 */
function InsetMap({
  world,
  frame,
  centre,
  targetId,
  answer,
  pickedId,
  quick = false,
  past,
  capital,
  caption,
  onExplore,
}: InsetMapProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const size = useBoxSize(boxRef);
  const hatchId = useId();
  const { enabled: motion } = useMotion();

  const geometry = getMapGeometry(world);
  const shapeById = useMemo(() => new Map(geometry.shapes.map((s) => [s.id, s])), [geometry]);
  const area = useMemo(() => regionArea(frame), [frame]);
  const shape = shapeById.get(targetId);
  const picked = pickedId === undefined ? undefined : shapeById.get(pickedId);

  // Where the map zooms to: the largest part, never the box round all the parts (France's
  // would be in the Atlantic); in capital games the part with the capital, and the
  // capital itself, so its mark is always in view (Kiribati's South Tarawa).
  const capitalLon = capital?.lonLat[0];
  const capitalLat = capital?.lonLat[1];
  const target = useMemo((): MapBounds | undefined => {
    if (!shape) return undefined;
    if (capitalLon === undefined || capitalLat === undefined) return shape.labelBounds;
    const lonLat: [number, number] = [capitalLon, capitalLat];
    const part = partBoundsAt(world, targetId, lonLat) ?? shape.labelBounds;
    const point = toMapPoint(lonLat);
    const [[x0, y0], [x1, y1]] = part;
    return [
      [Math.min(x0, point[0]), Math.min(y0, point[1])],
      [Math.max(x1, point[0]), Math.max(y1, point[1])],
    ];
  }, [world, shape, targetId, capitalLon, capitalLat]);

  const answered = answer !== undefined && target !== undefined;
  // The question whose flat map is showing: the globe has turned to it, or the player has
  // taken hold of the map.
  const [flatFor, setFlatFor] = useState<string>();
  const flat = answered && (!motion || quick || flatFor === targetId);
  // The question whose map the player has moved: nothing moves by itself there any more.
  const explored = useRef<string>(undefined);

  const marks = useMemo(() => {
    const kinds = new Map<string, MarkKind>();
    for (const { id, correct } of past ?? []) kinds.set(id, correct ? 'past-right' : 'past-wrong');
    if (answered) {
      // Last, so their borders are drawn over the others'.
      for (const id of [pickedId, targetId]) if (id !== undefined) kinds.delete(id);
      if (pickedId !== undefined) kinds.set(pickedId, 'picked');
      kinds.set(targetId, answer === 'right' ? 'right' : 'reveal');
    }
    return [...kinds].flatMap(([id, kind]): InsetMark[] => {
      const bounds = id === targetId && target ? target : shapeById.get(id)?.labelBounds;
      if (!bounds) return [];
      const lonLat = toLonLat(middleOf(bounds));
      const current = !kind.startsWith('past-');
      return [{ id, kind, hatch: HATCH_OF[kind], current, lonLat, span: spanOf(bounds) }];
    });
  }, [past, answered, answer, pickedId, targetId, target, shapeById]);

  // The first stop: the country picked after a miss, else the answer.
  const firstStop = picked?.labelBounds ?? target;
  const face = useMemo(
    () => (answered && firstStop ? toLonLat(middleOf(firstStop)) : undefined),
    [answered, firstStop],
  );
  // On the globe a missed answer isn't shown yet: that comes after the country picked.
  const globeMarks = useMemo(
    () => (picked ? marks.filter((m) => m.kind !== 'reveal') : marks),
    [marks, picked],
  );

  const ready = size !== null && size.width > 0 && size.height > 0;

  // Before it is painted: a new answer pulses on both copies of the map.
  useLayoutEffect(() => {
    if (svgRef.current) playAgain(svgRef.current);
  }, [answered, targetId]);

  /** Puts everything that depends on the zoom in its place, every frame. */
  const nameWidth = useRef<{ name: string; width: number; box: number; left: number } | null>(null);
  const place = useCallback(
    (view: InsetView) => {
      const svg = svgRef.current;
      if (!svg || !size) return;
      /** A map point in px, on the copy of the map nearest the middle of the view. */
      const inView = ([x, y]: [number, number]) =>
        toInset(view, [nearestX(x, (size.width / 2 - view.x) / view.k), y]);
      svg
        .querySelector('.inset-map-zoom')
        ?.setAttribute('transform', `translate(${view.x}, ${view.y}) scale(${view.k})`);
      showSecondCopy(svg, needsSecondCopy(view, size.width), explored.current === targetId);
      for (const pattern of svg.querySelectorAll('pattern')) {
        pattern.setAttribute('patternTransform', `rotate(45) scale(${1 / view.k})`);
      }
      let ringed = false;
      for (const ring of svg.querySelectorAll<SVGCircleElement>('[data-ring]')) {
        const id = ring.dataset.ring;
        const bounds = id === targetId ? target : shapeById.get(id ?? '')?.labelBounds;
        const small = bounds !== undefined && spanOf(bounds) * view.k < RING_BELOW;
        ring.setAttribute('visibility', small ? 'visible' : 'hidden');
        if (!small) continue;
        if (id === targetId) ringed = true;
        const [x, y] = inView(middleOf(bounds));
        ring.setAttribute('transform', `translate(${x}, ${y})`);
      }
      const mark = svg.querySelector('.inset-map-capital-mark');
      const name = svg.querySelector<SVGTextElement>('.inset-map-capital-name');
      if (!mark || !name || capitalLon === undefined || capitalLat === undefined) return;
      const [x, y] = inView(toMapPoint([capitalLon, capitalLat]));
      mark.setAttribute('transform', `translate(${x}, ${y})`);
      // jsdom can't measure text.
      const text = name.textContent;
      // Measured once per name and map size, not on every frame. The zoom buttons take more
      // of the left edge on a sideways phone, where they are side by side.
      if (nameWidth.current?.name !== text || nameWidth.current.box !== size.width) {
        const buttons = svg.parentElement?.querySelector<HTMLElement>('.zoom-buttons');
        // A name wider than the whole map (on a sideways phone) is squeezed to fit.
        const room = size.width - 2 * NAME_MARGIN;
        name.removeAttribute('textLength');
        const width = name.getComputedTextLength?.() ?? 0;
        if (width > room) name.setAttribute('textLength', String(room));
        nameWidth.current = {
          name: text,
          width: Math.min(width, room),
          box: size.width,
          left: buttons ? buttons.offsetLeft + buttons.offsetWidth + NAME_MARGIN : NAME_MARGIN,
        };
      }
      const gap = ringed ? RING_RADIUS + 4 : 11;
      const at = namePlace(x, size.width, nameWidth.current.width, gap, nameWidth.current.left);
      name.setAttribute('x', String(at.x));
      name.setAttribute('y', String(at.y));
    },
    [size, target, targetId, shapeById, capitalLon, capitalLat],
  );

  const explore = () => {
    explored.current = targetId;
    setFlatFor(targetId);
    onExplore?.();
  };
  // Finer shapes once the map is zoomed in (ADR 0042), as on the map game's map: all of the
  // view at once, after a glide or gesture. The asked country's are loaded while it is asked.
  const layerRef = useRef<SVGGElement>(null);
  const { detail, ...detailEvents } = useMapDetail({ svgRef, layerRef });
  useEffect(() => {
    countryDetail(targetId).catch(() => {}); // the map's shape will do
  }, [targetId]);
  // The printed-paper look (ADR 0048), under and over the flat map; the globe has its own.
  const land = useMemo(() => landOf(geometry.shapes, detail), [geometry, detail]);
  const { underRef, overRef, paper } = usePaper(geometry, land, { unhurried: true });
  const zoom = useInsetZoom(svgRef, {
    size,
    enabled: answered,
    onView: (view) => {
      place(view);
      if (size) paper.move(view, size);
      detailEvents.onZoom({ k: view.k, pixelsPerUnit: 1 });
    },
    onGrab: explore,
    onStart: () => {
      paper.hold();
      detailEvents.onZoomStart();
    },
    onEnd: () => {
      paper.settle();
      detailEvents.onZoomEnd();
    },
  });
  // Stable, so Land is drawn again only for new detail.
  const clipId = useCallback((id: string) => `${hatchId}-cells-${id}`, [hatchId]);
  const fills = (id: string) => {
    const shape = shapeById.get(id);
    return shape ? shapeFills(shape, detail.get(id), `url(#${clipId(id)})`) : [];
  };
  const coasts = (id: string) => {
    const shape = shapeById.get(id);
    return shape ? shapeCoasts(shape, detail.get(id), `url(#${clipId(id)})`) : [];
  };

  // The answer's sequence, after the globe's turn: in on the answer, or first on the
  // country picked and then across to it.
  const sizeNow = useRef(size);
  useLayoutEffect(() => {
    sizeNow.current = size;
  }, [size]);
  useLayoutEffect(() => {
    const box = sizeNow.current;
    if (!ready || !box || !answered || !target || !firstStop) return;
    if (explored.current === targetId) return;
    const end = () => targetView(sizeNow.current ?? box, area, target);
    if (!motion) {
      zoom.show(end());
      return;
    }
    if (!flat) {
      zoom.show(globeView(box, firstStop));
      return;
    }
    let hold: ReturnType<typeof setTimeout> | undefined;
    if (quick) {
      zoom.show(globeView(box, firstStop));
      zoom.glide(end(), QUICK_GLIDE_MS);
    } else if (firstStop === target) {
      zoom.glide(end(), GLIDE_MS);
    } else {
      zoom.glide(targetView(box, area, firstStop), PICKED_GLIDE_MS, () => {
        hold = setTimeout(() => {
          // Not if the player took hold of the map meanwhile.
          if (explored.current !== targetId) zoom.glide(end(), ACROSS_MS);
        }, PICKED_HOLD_MS);
      });
    }
    return () => {
      clearTimeout(hold);
      zoom.stop();
    };
  }, [ready, answered, target, firstStop, targetId, area, motion, quick, flat, zoom]);

  // A new size: the player's view keeps its middle, the sequence jumps to where it ends.
  const lastSize = useRef<BoxSize | null>(null);
  useLayoutEffect(() => {
    const old = lastSize.current;
    lastSize.current = size;
    if (!old || !size || old === size || !answered || !target || !firstStop) return;
    if (explored.current === targetId) {
      const { x, y, k } = zoom.current();
      zoom.show({ x: x + (size.width - old.width) / 2, y: y + (size.height - old.height) / 2, k });
    } else {
      zoom.show(flat ? targetView(size, area, target) : globeView(size, firstStop));
    }
  }, [size, answered, target, firstStop, targetId, flat, area, zoom]);

  // New marks are placed too, before they are painted.
  useLayoutEffect(() => {
    if (answered) place(zoom.current());
  }, [answered, marks, place, zoom]);

  const showFlat = useCallback(() => setFlatFor(targetId), [targetId]);

  // Everything in map units. Both copies of the map are made of these same elements.
  const wholeWorld = (
    <>
      <Land world={world} detail={detail} clipId={clipId} />
      {marks.map(({ id, kind, hatch }) => {
        return (
          <g key={id}>
            {fills(id).map(({ d, clip, piece }, i) => (
              <path
                key={i}
                data-id={id}
                clipPath={clip}
                className={`inset-map-answer inset-map-answer--${kind}${kind === 'reveal' && picked ? ' inset-map-answer--after-picked' : ''}${piece ? ' map-detail-piece' : ''}`}
                d={d}
              />
            ))}
            {coasts(id).map(({ d, clip }, i) => (
              <path
                key={`coast-${i}`}
                clipPath={clip}
                className={`inset-map-answer inset-map-answer--${kind} map-detail-coast`}
                d={d}
              />
            ))}
            {hatch &&
              fills(id).map(({ d, clip }, i) => (
                <path
                  key={`hatch-${i}`}
                  data-hatch-for={id}
                  clipPath={clip}
                  className="inset-map-hatching"
                  d={d}
                  fill={`url(#${hatchId}-${hatch})`}
                />
              ))}
          </g>
        );
      })}
      {/* The shapes the detail replaces fade out here (useMapDetail). */}
      <g data-fade="" />
    </>
  );

  return (
    <figure
      className={`inset-map ${flat ? 'inset-map--flat' : 'inset-map--globe'}${answered ? ' inset-map--answered' : ''}`}
    >
      <DegreeFrame className="inset-map-frame">
        <div ref={boxRef} className="inset-map-box">
          {ready && (
            <>
              <div ref={underRef} className="paper-map" aria-hidden="true" />
              <svg
                ref={svgRef}
                className="inset-map-svg"
                width={size.width}
                height={size.height}
                viewBox={`0 0 ${size.width} ${size.height}`}
                aria-hidden="true"
                focusable="false"
              >
                <defs>
                  {/* Drawn in map units inside the zoomed group: scaled back to px. */}
                  {(['ok', 'wrong'] as const).map((kind) => (
                    <pattern
                      key={kind}
                      id={`${hatchId}-${kind}`}
                      patternUnits="userSpaceOnUse"
                      width="5"
                      height="5"
                    >
                      <rect className={`inset-map-hatch-line--${kind}`} width="1.4" height="5" />
                    </pattern>
                  ))}
                  {[...detail].map(
                    ([id, finer]) =>
                      finer.clip && (
                        <clipPath key={id} id={clipId(id)}>
                          <path d={finer.clip} clipRule="evenodd" />
                        </clipPath>
                      ),
                  )}
                </defs>
                <g ref={layerRef} className="inset-map-zoom">
                  {/* Two copies side by side: the map goes round (ADR 0043). The second is
                      hidden while the view doesn't reach it (place). */}
                  {[0, 1].map((copy) => (
                    <g
                      key={copy}
                      data-copy={copy}
                      transform={copy ? `translate(${copy * MAP_WIDTH})` : undefined}
                    >
                      {wholeWorld}
                    </g>
                  ))}
                </g>
                {answered && (
                  <g key={targetId} className="inset-map-marks">
                    {marks
                      .filter((m) => m.current)
                      .map(({ id, kind }) => (
                        <circle
                          key={id}
                          data-ring={id}
                          className={`inset-map-ring inset-map-ring--${kind}`}
                          r={RING_RADIUS}
                        />
                      ))}
                    {capital && (
                      <g className="inset-map-capital-mark">
                        <circle className="inset-map-capital" r={6} />
                        <circle className="inset-map-capital-dot" r={2.4} />
                        <text className="inset-map-capital-name" lengthAdjust="spacingAndGlyphs">
                          {capital.name}
                        </text>
                      </g>
                    )}
                  </g>
                )}
              </svg>
              <div ref={overRef} className="paper-map" aria-hidden="true" />
              <InsetGlobe
                world={world}
                centre={centre}
                wholeWorld={frame === undefined}
                question={targetId}
                marks={globeMarks}
                face={face}
                hidden={flat}
                side={Math.min(size.width, size.height)}
                onFaced={showFlat}
              />
              {answered && (
                <ZoomButtons
                  resetLabel={frame ? 'Show the whole region' : 'Show the whole map'}
                  onZoomIn={() => {
                    explore();
                    zoom.zoomIn();
                  }}
                  onZoomOut={() => {
                    explore();
                    zoom.zoomOut();
                  }}
                  onReset={() => {
                    explore();
                    zoom.glide(restView(size, area), RESET_MS);
                  }}
                />
              )}
            </>
          )}
        </div>
      </DegreeFrame>
      <figcaption className="inset-map-caption note" aria-hidden="true">
        {caption}
      </figcaption>
    </figure>
  );
}

const RESET_MS = 500;

/** The flat map as the globe leaves off: the country in the middle, at the same size. */
function globeView({ width, height }: BoxSize, bounds: MapBounds): InsetView {
  const k = GLOBE_UNITS * Math.min(width, height);
  const [x, y] = middleOf(bounds);
  return { x: width / 2 - k * x, y: height / 2 - k * y, k };
}

/**
 * Where a capital's name goes, from its mark at `x`: beside it, towards the middle of the
 * map. A long name ("City of San Marino") on a narrow map may run off it: then on the
 * mark's other side, or where neither has room, above it, kept inside the map and, where
 * it fits, clear of the zoom buttons, which end at `buttons` ("Sri Jayawardenepura Kotte" on a phone).
 */
function namePlace(x: number, boxWidth: number, width: number, gap: number, buttons: number) {
  const right = boxWidth - x - NAME_MARGIN;
  const left = x - NAME_MARGIN;
  const need = width + gap;
  const toLeft = x > boxWidth * 0.62;
  if (need <= (toLeft ? left : right)) return { x: toLeft ? -need : gap, y: 5 };
  if (need <= (toLeft ? right : left)) return { x: toLeft ? gap : -need, y: 5 };
  const clear = boxWidth - width - NAME_MARGIN >= buttons ? buttons - x : -left;
  return { x: Math.max(clear, Math.min(-width / 2, right - width)), y: -gap - 4 };
}

/**
 * Every shape, in map units: drawn once per world and detail shown, whatever is asked. A
 * shape with detail is drawn with it (ADR 0042).
 */
const Land = memo(function Land({
  world,
  detail,
  clipId,
}: {
  world: WorldTopology;
  detail: ReadonlyMap<string, CountryDetail>;
  clipId: (id: string) => string;
}) {
  const { shapes } = getMapGeometry(world);
  return (
    <g className="inset-map-land">
      {shapes.map((shape) => {
        const { id, d } = shape;
        const finer = detail.get(id);
        if (!finer && !shape.coast) return <path key={id} data-id={id} d={d} />;
        const clip = `url(#${clipId(id)})`;
        return (
          <g key={id}>
            {shapeFills(shape, finer, clip).map(({ d, clip, piece }, i) => (
              <path
                key={i}
                data-id={id}
                d={d}
                clipPath={clip}
                className={piece ? 'map-detail-piece' : undefined}
              />
            ))}
            {shapeCoasts(shape, finer, clip).map(({ d, clip }, i) => (
              <path key={`coast-${i}`} className="map-detail-coast" d={d} clipPath={clip} />
            ))}
          </g>
        );
      })}
    </g>
  );
});

export default InsetMap;
