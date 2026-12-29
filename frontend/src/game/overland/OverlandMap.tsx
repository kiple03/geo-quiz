import { zoomIdentity } from 'd3-zoom';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  type MouseEvent,
} from 'react';
import type { WorldTopology } from '../../data/types';
import { blankLand } from '../../map/blankLand';
import { cull, culledPaths, showSecondCopy } from '../../map/cull';
import { shapeCoasts, shapeFills } from '../../map/detail';
import { getMapGeometry, goesRound, type MapBounds, type MapShape } from '../../map/geometry';
import { landOf } from '../../map/paper/land';
import { inPixels } from '../../map/paper/sheet';
import { usePaper } from '../../map/paper/usePaper';
import { useMapDetail } from '../../map/useMapDetail';
import { useMapZoom, type MapView } from '../../map/useMapZoom';
import { needsSecondCopy, nearestBounds, nearestX, unionBounds } from '../../map/wrap';
import ZoomButtons from '../../map/ZoomButtons';
import { bendsOf } from './bends';
import { checksTransform } from './checksTransform';
import GoalChecks from './GoalChecks';
import { partOf, pieceBetween, ringRound, type Piece } from './pieces';
import type { Leg } from './routes';
import '../fill/FillMap.css';
import './OverlandMap.css';

type Point = [x: number, y: number];

/** How a country looks: on the route, off the shortest way, or one that didn't border. */
export type CountryLook = 'route' | 'detour' | 'wrong';

export interface MapLine {
  /** The player's own, or a perfect route. */
  kind: 'mine' | 'perfect';
  legs: readonly Leg[];
  /** Only hinted at: the results show one line at a time. */
  faint?: boolean;
}

/** A country marked for a moment, or picked; `key` is new for each mark. */
export interface MarkedCountry {
  id: string;
  key: number;
}

/** A stop's number in the results. */
export interface StopNumber {
  n: number;
  kind: 'mine' | 'off' | 'perfect';
}

interface OverlandMapProps {
  world: WorldTopology;
  ends: readonly [from: string, to: string];
  /** Every country drawn, the ends too. All other land is blank, so it gives nothing away. */
  looks: ReadonlyMap<string, CountryLook>;
  lines: readonly MapLine[];
  /** A country's capital, which the lines go by. */
  capitalOf: (id: string) => Point | undefined;
  nameOf: (id: string) => string;
  /** The country just named, on the route. */
  latest?: MarkedCountry;
  /** The country just named that didn't border: shown for a moment, so the player learns it. */
  wrong?: MarkedCountry;
  /** The results: a country picked in the log or on the map. */
  picked?: MarkedCountry;
  /** The results: the routes the home view fits, besides the ends. */
  frame?: readonly string[];
  numbers?: ReadonlyMap<string, StopNumber>;
  onPick?: (id: string) => void;
  label: string;
}

/** A country looks small under this width on screen (px): it gets a ring, not an outline. */
const SMALL_PX = 24;
/** A ring's radius on screen, px. */
const RING_RADIUS = 14;
/** How long the map shows where a wrong country is, before it goes back, ms. */
const WRONG_MS = 3000;

/** Of what the view fits, in map units: the most of an end, so Russia doesn't fill the screen. */
const END_REACH = 45;
/** Round a stop on the way. */
const STOP_REACH = 6;
/** Round a wrong country. */
const WRONG_REACH = 25;

/** The names on the map, px: a letter's width, the height, and how far from their stop. */
const LETTER = 7.4;
const LINE = { above: 12, below: 4 };
const NAME_AT = { country: -8, number: 24, ends: [-14, 24, -32] } as const;
/** An end's ring or dot, px, which no name covers. */
const END_MARK = 9;
/** The goal's name is over its country, so the checks show, unless that is further off than this. */
const OVER_GOAL = { gap: 6, most: 90 };
/** A cut-off piece's name, px: a letter's width, and its box from the point the line goes by. */
const PIECE_LETTER = 6.4;
const PIECE_BOX = {
  left: { right: -9, top: -15, bottom: 14 },
  above: { right: 0, top: -36, bottom: -7 },
  below: { right: 0, top: 6, bottom: 35 },
} as const;
/** The zoom buttons, in the corner at the bottom left, px. */
const BUTTONS = { width: 52, height: 126 };

/** How wide a country looks, in map units: its main part's larger side (France without Guiana). */
const looksWide = ({ labelBounds: [[x0, y0], [x1, y1]] }: MapShape) => Math.max(x1 - x0, y1 - y0);

const boxRound = ([x, y]: Point, reach: number): MapBounds => [
  [x - reach, y - reach],
  [x + reach, y + reach],
];

type Box = readonly [left: number, top: number, right: number, bottom: number];
const meet = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/**
 * The map of Overland (ADR 0080): blank land, on which the countries named appear, with a line
 * from capital to capital. Built from the flat maps' parts, as the other games' are. It starts on
 * both ends, and only zooms out, to the whole journey, never into one country.
 */
function OverlandMap({
  world,
  ends: [from, to],
  looks,
  lines,
  capitalOf,
  nameOf,
  latest,
  wrong,
  picked,
  frame,
  numbers,
  onPick,
  label,
}: OverlandMapProps) {
  const map = getMapGeometry(world);
  const { width, height, shapes, around } = map;
  const shapeById = useMemo(() => new Map(shapes.map((s) => [s.id, s])), [shapes]);
  const svgRef = useRef<SVGSVGElement>(null);
  const layerRef = useRef<SVGGElement>(null);
  const defsId = `overland${useId().replace(/[^\w-]/g, '')}`;
  const viewRef = useRef<MapView>({
    k: 1,
    pixelsPerUnit: 0,
    homeK: 1,
    deepest: false,
    transform: zoomIdentity,
    extent: [
      [0, 0],
      [width, height],
    ],
  });
  const culledRef = useRef<ReturnType<typeof culledPaths>>([]);

  /** Where the line stops in a country: its capital, or its middle if it has none. */
  const stopOf = useCallback(
    (id: string): Point => {
      const [x, y] = shapeById.get(id)?.labelPoint ?? [0, 0];
      const capital = capitalOf(id);
      if (!capital) return [x, y];
      const [cx, cy] = map.toPoint(capital);
      return [nearestX(cx, x, around), cy];
    },
    [capitalOf, shapeById, map, around],
  );

  /** Places the ends, the stops and their names, in screen px: names never cover each other. */
  const placeNames = useCallback(
    (svg: SVGSVGElement, { transform: t, extent, k, pixelsPerUnit }: MapView) => {
      const px = pixelsPerUnit || 1;
      const [[left, top], [right, bottom]] = extent.map(([x, y]) => [x * px, y * px]);
      const middle = t.invertX((extent[0][0] + extent[1][0]) / 2);
      const onScreen = ([x, y]: Point): Point => {
        const [sx, sy] = t.apply([nearestX(x, middle, around), y]);
        return [sx * px, sy * px];
      };
      const place = (mark: SVGGElement, [x, y]: Point) =>
        mark.setAttribute('transform', `translate(${x / px} ${y / px}) scale(${1 / px})`);
      const taken: Box[] = [];

      // The ends first, with their names above the pin, or where there is room.
      for (const end of svg.querySelectorAll<SVGGElement>('.overland-end')) {
        const [x, y] = onScreen(stopOf(end.dataset.at!));
        place(end, [x, y]);
        const text = end.querySelector('text')!;
        const half = (text.textContent.length * LETTER) / 2 + 2;
        const boxAt = (at: number): Box => {
          // Moved sideways off the edges, and off the zoom buttons.
          const byButtons = y + at + LINE.below > bottom - BUTTONS.height && x > left + 52;
          const least = left + (byButtons ? BUTTONS.width + 2 : 4);
          const shift = Math.max(least - (x - half), Math.min(0, right - 4 - (x + half)));
          return [x - half + shift, y + at - LINE.above, x + half + shift, y + at + LINE.below];
        };
        const goal = end.dataset.at === to ? shapeById.get(to) : undefined;
        const over = goal ? t.applyY(goal.labelBounds[0][1]) * px - OVER_GOAL.gap - y : 0;
        const isOver = goal !== undefined && over > -OVER_GOAL.most;
        const at =
          [...(isOver ? [Math.min(over, NAME_AT.ends[0])] : []), ...NAME_AT.ends].find((dy) => {
            const box = boxAt(dy);
            return box[1] >= top && !taken.some((other) => meet(box, other));
          }) ?? NAME_AT.ends[1];
        const box = boxAt(at);
        // An end out of view keeps its name by it, or it would float at the edge.
        const inView = x > left && x < right;
        text.setAttribute('x', String(inView ? (box[0] + box[2]) / 2 - x : 0));
        text.setAttribute('y', String(at));
        taken.push(box, [x - END_MARK, y - END_MARK, x + END_MARK, y + END_MARK]);
      }

      for (const stop of svg.querySelectorAll<SVGGElement>('.overland-stop')) {
        const id = stop.dataset.at!;
        const shape = shapeById.get(id);
        const text = stop.querySelector('text.overland-name');
        // A name is on its country's middle, and the dot or number on its capital; a huge
        // country's middle may be out of view, and then its name is by the capital too.
        let at = onScreen(stopOf(id));
        if (shape && !stop.hasAttribute('data-stop')) {
          const [x, y] = onScreen(shape.labelPoint);
          if (x > left + 40 && x < right - 40 && y > top + 20 && y < bottom - 13) at = [x, y];
        }
        place(stop, at);
        if (!text) continue;
        const dy = stop.hasAttribute('data-stop') ? NAME_AT.number : NAME_AT.country;
        const half = (text.textContent.length * LETTER) / 2 + 2;
        const [x, y] = at;
        const box: Box = [x - half, y + dy - LINE.above, x + half, y + dy + LINE.below];
        const fits =
          stop.hasAttribute('data-always') ||
          (shape !== undefined &&
            looksWide(shape) * k * px >= half * 2.2 &&
            !taken.some((other) => meet(box, other)));
        text.setAttribute('y', String(dy));
        text.toggleAttribute('data-hidden', !fits);
        if (fits) taken.push(box);
      }

      // Last, as a country's name matters more.
      for (const mark of svg.querySelectorAll<SVGGElement>('.overland-piece')) {
        const [a, b] = mark.dataset.leg!.split('-');
        const piece = pieceBetween(a, b)!;
        const { name, of, at, side, least } = piece;
        const [x, y] = onScreen(map.toPoint([...at]));
        place(mark, [x, y]);
        const wide = Math.max(name.length, partOf(piece, nameOf(of)).length) * PIECE_LETTER;
        const { right: end, top: over, bottom: under } = PIECE_BOX[side];
        const most = x + (side === 'left' ? end : wide / 2);
        const box: Box = [most - wide, y + over, most, y + under];
        const fits =
          k * px >= least &&
          box[0] >= left &&
          box[2] <= right &&
          box[1] >= top &&
          box[3] <= bottom &&
          !taken.some((other) => meet(box, other));
        mark.toggleAttribute('data-hidden', !fits);
        if (fits) taken.push(box);
      }
    },
    [stopOf, shapeById, around, to, map, nameOf],
  );

  /** On every zoom frame, outside React: culls what is out of view, sizes and places marks. */
  const update = useCallback(
    (view: MapView, rendered = false) => {
      viewRef.current = view;
      const svg = svgRef.current;
      if (!svg) return;
      showSecondCopy(svg, needsSecondCopy(view.transform, view.extent[1][0], around), true);
      if (rendered) culledRef.current = culledPaths(svg, shapeById);
      cull(culledRef.current, view.transform, view.extent);
      const scale = view.k * (view.pixelsPerUnit || 1);
      for (const mark of svg.querySelectorAll<SVGGElement>('[data-mark-for]')) {
        const shape = shapeById.get(mark.dataset.markFor!);
        mark.toggleAttribute('data-small', !shape || looksWide(shape) * scale < SMALL_PX);
        mark.querySelector('circle')?.setAttribute('r', String(RING_RADIUS / scale));
      }
      for (const pattern of svg.querySelectorAll('.fill-map__hatch')) {
        pattern.setAttribute('patternTransform', `rotate(45) scale(${1 / scale})`);
      }
      const goal = shapeById.get(to);
      if (goal) {
        const [[x0, y0], [x1, y1]] = goal.labelBounds;
        svg
          .querySelector('.overland-checks')
          ?.setAttribute(
            'patternTransform',
            checksTransform(Math.min(x1 - x0, y1 - y0) * scale, scale),
          );
      }
      placeNames(svg, view);
    },
    [shapeById, around, placeNames, to],
  );

  // Both ends, and the routes in the results, with some room round them.
  const frameKey = frame?.join(' ');
  const home = useMemo<MapBounds>(() => {
    const boxes = [from, to].map((id): MapBounds => {
      const [[x0, y0], [x1, y1]] = shapeById.get(id)?.labelBounds ?? boxRound(stopOf(id), 0);
      const [[left, top], [right, bottom]] = boxRound(stopOf(id), END_REACH);
      return [
        [Math.max(x0, left), Math.max(y0, top)],
        [Math.min(x1, right), Math.min(y1, bottom)],
      ];
    });
    const stops = frameKey ? frameKey.split(' ') : [];
    // All beside the first end, on the short way round the world.
    const [[left], [right]] = boxes[0];
    const near = [...boxes, ...stops.map((id) => boxRound(stopOf(id), STOP_REACH))].map((box) =>
      nearestBounds(box, (left + right) / 2, around),
    );
    const [x0, y0] = [0, 1].map((i) => Math.min(...near.map(([least]) => least[i])));
    const [x1, y1] = [0, 1].map((i) => Math.max(...near.map(([, most]) => most[i])));
    const room = 0.14 * Math.max(x1 - x0, y1 - y0, 40);
    // On a phone the first stops of the results stay clear of the zoom buttons.
    const buttons = frameKey && window.innerWidth < 700 ? 0.12 * (x1 - x0) : 0;
    return [
      [x0 - room - buttons, y0 - room],
      [x1 + room, y1 + room],
    ];
  }, [shapeById, from, to, frameKey, around, stopOf]);

  const { detail, ...detailEvents } = useMapDetail({ svgRef, layerRef, enabled: true });
  const land = blankLand(world, shapes);
  const drawn = useMemo(() => shapes.filter(({ id }) => looks.has(id)), [shapes, looks]);
  // Printed from what is drawn, so no border of another country shows (ADR 0048).
  const paperLand = useMemo(
    () => [land, ...(detail.size > 0 ? landOf(drawn, detail) : [])],
    [land, detail, drawn],
  );
  const { underRef, overRef, paper } = usePaper(map, paperLand);
  const zoom = useMapZoom(svgRef, layerRef, {
    mapKey: map.key,
    around,
    width,
    height,
    initialView: 'home',
    home,
    onZoom: (view) => {
      update(view);
      const { view: inPx, size } = inPixels(view);
      paper.move(inPx, size);
      detailEvents.onZoom(view);
    },
    onZoomStart: () => {
      paper.hold();
      detailEvents.onZoomStart();
    },
    onZoomEnd: () => {
      paper.settle();
      detailEvents.onZoomEnd();
    },
  });
  useLayoutEffect(() => update(viewRef.current, true));

  /** The boxes of all that is drawn, for a view of the whole journey. */
  const journeyRef = useRef<MapBounds[]>([]);
  useLayoutEffect(() => {
    journeyRef.current = [...looks.keys()].map((id) => boxRound(stopOf(id), STOP_REACH));
  }, [looks, stopOf]);

  // In the results the zoom stays the player's: a picked country is only brought into view.
  const pickedId = picked?.id;
  const pickedKey = picked?.key;
  useEffect(() => {
    if (pickedId && shapeById.has(pickedId)) zoom.nudge(boxRound(stopOf(pickedId), 0));
  }, [pickedId, pickedKey, shapeById, zoom, stopOf]);

  // A country named whose capital is out of view: out to the whole journey.
  const shown = wrong ?? latest;
  const shownId = shown?.id;
  const shownKey = shown?.key;
  const isWrong = shown !== undefined && shown === wrong;
  // Whether the map is on its way back from a wrong country, so what is in view now says nothing.
  const goesBack = useRef(false);
  useEffect(() => {
    if (!shownId || shownKey === undefined || !shapeById.has(shownId)) return;
    const isGoingBack = goesBack.current;
    goesBack.current = false;
    const { transform: t, extent } = viewRef.current;
    const [[left, top], [right, bottom]] = extent;
    const [sx, sy] = stopOf(shownId);
    const [x, y] = t.apply([nearestX(sx, t.invertX((left + right) / 2), around), sy]);
    if (!isGoingBack && x >= left && x <= right && y >= top && y <= bottom) return;
    const showJourney = () => zoom.reveal(unionBounds(journeyRef.current, around)!);
    if (!isWrong) return showJourney();
    // A look at where the wrong one is, with the journey still in view; then back.
    zoom.reveal(unionBounds([home, boxRound(stopOf(shownId), WRONG_REACH)], around)!);
    let isBack = false;
    const goBack = () => {
      if (isBack) return;
      isBack = true;
      zoom.reset();
      showJourney();
    };
    const timer = setTimeout(goBack, WRONG_MS);
    return () => {
      clearTimeout(timer);
      goesBack.current = !isBack;
      goBack();
    };
  }, [shownId, shownKey, isWrong, shapeById, zoom, around, stopOf, home]);

  const handleClick = (event: MouseEvent<SVGSVGElement>) => {
    const target = event.target as Element;
    const id =
      target.closest('[data-at]')?.getAttribute('data-at') ??
      target.closest('[data-id]')?.getAttribute('data-id');
    if (id) onPick?.(id);
  };

  const clipOf = (id: string) => `url(#${defsId}-cells-${id})`;
  const cut = [...detail].filter(([id, finer]) => finer.clip && looks.has(id));
  const hatch = `url(#${defsId}-hatch)`;
  const checks = `url(#${defsId}-checks)`;

  const renderShape = (shape: MapShape) => {
    const { id } = shape;
    const look = looks.get(id)!;
    const finer = detail.get(id);
    const key = finer ? `${id}-finer` : id;
    const isNew = id === latest?.id;
    // The new one isn't culled: shown again, its animation would play again. Nor is finer
    // detail, which has islands far outside the shape's bounds, as in WorldMap.
    const culled = isNew || finer ? undefined : id;
    const className = `fill-map__shape fill-map__shape--found overland-country--${id === to ? 'goal' : look}${isNew ? ' fill-map__shape--new' : ''}`;
    return [
      ...shapeFills(shape, finer, clipOf(id)).map(({ d, clip, piece }, i) => (
        <path
          key={`${key}-${i}`}
          d={d}
          data-id={id}
          data-cull={culled}
          clipPath={clip}
          className={`${className}${piece ? ' map-detail-piece' : ''}`}
          style={id === to ? { fill: checks } : look === 'wrong' ? { fill: hatch } : undefined}
        />
      )),
      ...shapeCoasts(shape, finer, clipOf(id)).map(({ d, clip }, i) => (
        <path
          key={`${key}-coast-${i}`}
          d={d}
          data-cull={culled}
          clipPath={clip}
          className={`${className} map-detail-coast`}
        />
      )),
    ];
  };

  /** A cut-off piece's own outline, of the detail if that is shown. */
  const outlineOf = ({ of, at }: Piece) => {
    const point = map.toPoint([...at]);
    const finer = detail.get(of);
    const shape = shapeById.get(of);
    return (
      (finer && ringRound(finer.fill, point)) ??
      (shape && (!finer || finer.clip) ? ringRound(shape.d, point) : undefined)
    );
  };

  /** The paths of a line's legs: straight, but for one that would lie on top of another. */
  const pathsOf = (legs: readonly Leg[]) => {
    const routes = legs.map(([a, b]) => {
      const start = stopOf(a);
      const over = pieceBetween(a, b);
      return [start, ...(over ? [map.toPoint([...over.at]) as Point] : []), stopOf(b)].map(
        ([x, y]): Point => [nearestX(x, start[0], around), y],
      );
    });
    const bends = bendsOf(routes.map((points) => [points[0], points[points.length - 1]]));
    return routes.map((points, i) => {
      const bend = points.length === 2 ? bends[i] : undefined;
      return bend
        ? `M${points[0].join()}Q${bend.join()},${points[1].join()}`
        : `M${points.map((at) => at.join()).join('L')}`;
    });
  };

  // The pieces that a line in full goes by.
  const seen = new Set<string>();
  const pieces = lines
    .filter(({ faint }) => !faint)
    .flatMap(({ legs }) => legs)
    .flatMap(([a, b]) => {
      const piece = pieceBetween(a, b);
      // On the way in and out again, as by Borneo, it is there once.
      const isThere = piece && seen.has(piece.name);
      if (piece) seen.add(piece.name);
      return piece && !isThere ? [{ piece, leg: `${a}-${b}`, outline: outlineOf(piece) }] : [];
    });

  const wrongShape = wrong && shapeById.get(wrong.id);
  const marks = [
    ...(latest ? [{ ...latest, kind: 'new' }] : []),
    ...(wrong ? [{ ...wrong, kind: 'wrong' }] : []),
    ...(picked ? [{ ...picked, kind: 'chosen' }] : []),
  ];

  const wholeWorld = (
    <>
      <path className="fill-map__land" d={land.d} />
      <path className="fill-map__coast" d={land.coast} />
      {drawn.map(renderShape)}
      <g data-fade="" aria-hidden="true" />
      {wrongShape && (
        <path
          key={`wrong-${wrong.key}`}
          className="overland-wrong overland-wrong-country"
          d={wrongShape.d}
          fill={hatch}
        />
      )}
      {pieces.map(({ piece, outline }) => (
        <path key={piece.name} className="overland-piece-outline" d={outline} />
      ))}
      {lines.map((line) => (
        <g
          key={line.kind}
          className={`overland-line overland-line--${line.kind}${line.faint ? ' overland-line--faint' : ''}`}
        >
          {pathsOf(line.legs).map((d, i) => (
            <g key={line.legs[i].join('-')} className="overland-leg">
              <path className="overland-line-edge" d={d} />
              <path className="overland-line-ink" d={d} />
            </g>
          ))}
        </g>
      ))}
      {marks.map(({ id, key, kind }) => {
        const shape = shapeById.get(id);
        return (
          shape && (
            // A new key each time, so the animation plays again.
            <g
              key={`${kind}-${id}-${key}`}
              data-mark-for={id}
              className={`fill-map__mark ${kind === 'wrong' ? 'overland-wrong overland-wrong-mark' : `fill-map__mark--${kind}`}`}
            >
              <path className="fill-map__outline" d={shape.d} />
              <circle
                className="fill-map__ring"
                cx={shape.labelPoint[0]}
                cy={shape.labelPoint[1]}
              />
            </g>
          )
        );
      })}
    </>
  );

  const stops = drawn.map(({ id }) => id).filter((id) => id !== from && id !== to);
  return (
    <div className={`fill-map overland-map${onPick ? ' overland-map--end' : ''}`}>
      <div ref={underRef} className="paper-map" aria-hidden="true" />
      <svg
        ref={svgRef}
        className="fill-map__svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={label}
        onClick={handleClick}
      >
        <defs>
          <pattern
            id={`${defsId}-hatch`}
            className="fill-map__hatch"
            patternUnits="userSpaceOnUse"
            width={5}
            height={5}
            patternTransform="rotate(45)"
          >
            <rect className="overland-hatch-ground" width={5} height={5} />
            <rect className="overland-hatch-line" width={1.3} height={5} />
          </pattern>
          <GoalChecks id={`${defsId}-checks`} />
          {cut.map(([id, finer]) => (
            <clipPath key={id} id={`${defsId}-cells-${id}`}>
              <path d={finer.clip!} clipRule="evenodd" />
            </clipPath>
          ))}
        </defs>
        {/* d3-zoom sets this group's transform; React never does. */}
        <g ref={layerRef}>
          {(goesRound(map) ? [0, 1] : [0]).map((copy) => (
            <g
              key={copy}
              data-copy={copy}
              transform={copy ? `translate(${copy * width})` : undefined}
            >
              {wholeWorld}
            </g>
          ))}
        </g>
        {/* Outside the zoomed layer, placed by `placeNames`. */}
        {stops
          .filter((id) => !numbers?.has(id))
          .map((id) => (
            <g key={`dot-${id}`} data-at={id} data-stop="" className="overland-stop">
              <circle className="overland-dot" r="3.4" />
            </g>
          ))}
        {stops.map((id) => {
          const number = numbers?.get(id);
          return (
            <g
              key={id}
              data-at={id}
              data-stop={number ? '' : undefined}
              data-always={id === picked?.id ? '' : undefined}
              className={`overland-stop overland-stop--${looks.get(id)}`}
            >
              {number && (
                <>
                  <circle className={`overland-number overland-number--${number.kind}`} r="9" />
                  <text className="overland-number-text" y="4">
                    {number.n}
                  </text>
                </>
              )}
              <text className="overland-name">{nameOf(id)}</text>
            </g>
          );
        })}
        {pieces.map(({ piece, piece: { name, of, side }, leg }) => (
          <g key={name} data-leg={leg} className={`overland-piece overland-piece--${side}`}>
            <circle className="overland-dot" r="2.6" />
            <text className="overland-name">{name}</text>
            <text className="overland-name overland-piece-of">{partOf(piece, nameOf(of))}</text>
          </g>
        ))}
        <g data-at={from} className="overland-end">
          <circle className="overland-start" r="7" />
          <circle className="overland-foot" r="2.8" />
          <text className="overland-name">{nameOf(from)}</text>
        </g>
        <g data-at={to} className="overland-end">
          <circle className="overland-dot" r="3.8" />
          <text className="overland-name">{nameOf(to)}</text>
        </g>
        {wrongShape && (
          <g
            key={wrong.key}
            data-at={wrong.id}
            data-always=""
            className="overland-stop overland-stop--wrong overland-wrong"
          >
            <text className="overland-name">{nameOf(wrong.id)}</text>
          </g>
        )}
      </svg>
      <div ref={overRef} className="paper-map" aria-hidden="true" />
      <ZoomButtons
        resetLabel="Show the whole journey"
        onZoomIn={zoom.zoomIn}
        onZoomOut={zoom.zoomOut}
        onReset={zoom.reset}
      />
    </div>
  );
}

export default OverlandMap;
