import { zoomIdentity } from 'd3-zoom';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  type MouseEvent,
  type Ref,
} from 'react';
import { merge, mesh, neighbors } from 'topojson-client';
import type { GeometryCollection, MultiPolygon, Polygon, Topology } from 'topojson-specification';
import type { WorldTopology } from '../../data/types';
import { cull, culledPaths, showSecondCopy } from '../../map/cull';
import { shapeCoasts, shapeFills, type ShapePath } from '../../map/detail';
import {
  getMapGeometry,
  goesRound,
  pathFor,
  projectBox,
  type GeoBox,
  type MapShape,
} from '../../map/geometry';
import { useMapDetail } from '../../map/useMapDetail';
import { useMapZoom, type MapView } from '../../map/useMapZoom';
import { needsSecondCopy, nearestX } from '../../map/wrap';
import { landOf, type LandPath } from '../../map/paper/land';
import { inPixels } from '../../map/paper/sheet';
import { usePaper } from '../../map/paper/usePaper';
import ZoomButtons from '../../map/ZoomButtons';
import type { AtlasTint } from '../regions';
import FillMapPointer, { type FillMapHandle } from './FillMapPointer';
import './FillMap.css';

/** A country looks small under this width on screen (px): it gets a ring, not an outline. */
export const SMALL_PX = 24;
/** A ring's radius on screen, px. */
const RING_RADIUS = 14;
/** Hatching: one line this wide every this many px, at any zoom. */
const HATCH_SPACING = 5;
const HATCH_LINE = 1.2;
/** Antarctica: its cut has no coast of its own (ADR 0043). */
const ANTARCTICA = 'ATA';

/** How wide a country looks, in map units: its main part's larger side (France without Guiana). */
function looksWide({ labelBounds: [[x0, y0], [x1, y1]] }: MapShape): number {
  return Math.max(x1 - x0, y1 - y0);
}

/** A country marked for a moment: the one just found, or one "already" found (a pulse). */
export interface MapMark {
  id: string;
  /** New for each mark, so the same country can pulse twice. */
  key: number;
}

export interface FillMapProps {
  world: WorldTopology;
  /** The countries of the game: the rest is land outside it (greyer, in normal mode). */
  area: ReadonlySet<string>;
  /** The colour of a found country: its region's (ADR 0044). */
  tintOf: (id: string) => AtlasTint | undefined;
  found: readonly string[];
  /** The country just found: ringed or outlined, and brought into view if it isn't. */
  latest?: MapMark;
  /** A country found already, typed again: its ring or outline pulses once. */
  pulse?: MapMark;
  /**
   * The name of a country of the game: shown when the player points at it, once it is found or
   * the game is over (issue #138).
   */
  nameOf?: (id: string) => string | undefined;
  /** Points at a found country from outside the map (its flag). */
  handleRef?: Ref<FillMapHandle>;
  /**
   * A region game's region: in hard mode the land outside it is greyer. Undefined for the
   * whole world.
   */
  region?: string;
  /** The region of any place, territories too; undefined for neutral land. */
  regionOf?: (id: string) => string | undefined;
  /** One blank land with only its coast; found countries on it (ADR 0044, 0047). */
  hard: boolean;
  /** The end: the countries missed, hatched red. */
  missed?: readonly string[];
  /** The end: a missed country picked, ringed and named on the map. */
  picked?: MapMark & { name: string };
  /** The end: a missed country tapped on the map. */
  onPick?: (id: string) => void;
  /** Where the map starts and the reset button goes back to: a region. */
  homeArea?: GeoBox;
  /** What screen readers are told the map shows: no names (ADR 0047). */
  label: string;
  /** Letters the found places' names on them where they fit (ADR 0069). */
  lettered?: boolean;
  /** A map in a box that only shows: no zoom, no buttons (Alaska). */
  fixed?: boolean;
}

/** A lettered name's size on screen, px, and how much of its place it may take. */
const NAME_PX = [8.5, 12.5] as const;
const NAME_WIDTH = 0.8;
const NAME_HEIGHT = 0.62;
/** A letter's width in the map's lettering, for its size. */
const LETTER = 0.52;

/** The size a name fits on its place at, px, or 0 where it doesn't. */
function letteredSize(name: string, shape: MapShape, scale: number): number {
  const [[x0, y0], [x1, y1]] = shape.labelBounds;
  // A slanting place (Nordland) is far smaller than its box: its breadth counts too.
  const wide = Math.min((x1 - x0) * NAME_WIDTH, shape.breadth * 1.35) * scale;
  const high = Math.min((y1 - y0) * NAME_HEIGHT, shape.breadth * 0.6) * scale;
  const size = Math.min(NAME_PX[1], wide / (name.length * LETTER), high);
  return size < NAME_PX[0] ? 0 : size;
}

/** The world's land as one shape, and its coast (hard mode, ADR 0047), worked out once. */
const landCache = new WeakMap<WorldTopology, { land: string; coast: string }>();
function mergedLand(world: WorldTopology, shapes: readonly MapShape[]) {
  const cached = landCache.get(world);
  if (cached) return cached;
  const topology = world as unknown as Topology<{ world: GeometryCollection }>;
  const all = topology.objects.world.geometries.filter(
    (g): g is Polygon | MultiPolygon => g.type === 'Polygon' || g.type === 'MultiPolygon',
  );
  const land = pathFor(merge(topology, all));
  // Lines with land on one side only, except Antarctica's cut; its own coast instead.
  const outline = pathFor(
    mesh(topology, topology.objects.world, (a, b) => a === b && a.id !== ANTARCTICA),
  );
  const antarctica = shapes.find((s) => s.id === ANTARCTICA)?.coast ?? '';
  const result = { land, coast: `${outline}${antarctica}` };
  landCache.set(world, result);
  return result;
}

const blankLands = new WeakMap<WorldTopology, LandPath>();
/** The same land for the paper map's coast (ADR 0048), the same object each time. */
function blankLand(world: WorldTopology, shapes: readonly MapShape[]): LandPath {
  let blank = blankLands.get(world);
  if (!blank) {
    const { land, coast } = mergedLand(world, shapes);
    blank = { d: land, coast };
    blankLands.set(world, blank);
  }
  return blank;
}

/**
 * Hard mode's land of a region game, and its border with the land outside. Territories are part
 * of it, and so is neutral land beside it (Northern Cyprus, Somaliland), or their borders
 * would show.
 */
function mergedRegion(
  world: WorldTopology,
  region: string,
  regionOf: (id: string) => string | undefined,
) {
  const topology = world as unknown as Topology<{ world: GeometryCollection }>;
  const all = topology.objects.world.geometries;
  const regions = all.map((g) => regionOf(String(g.id)));
  const beside = neighbors(all);
  const inside = new Set<unknown>(
    all.filter(
      (_, i) =>
        regions[i] === region ||
        (regions[i] === undefined && beside[i].some((n) => regions[n] === region)),
    ),
  );
  const polygons = all.filter(
    (g): g is Polygon | MultiPolygon =>
      inside.has(g) && (g.type === 'Polygon' || g.type === 'MultiPolygon'),
  );
  return {
    land: pathFor(merge(topology, polygons)),
    border: pathFor(
      mesh(topology, topology.objects.world, (a, b) => inside.has(a) !== inside.has(b)),
    ),
  };
}

/**
 * The map of Fill the map (ADR 0044, 0047): countries take their region's colour as they are
 * found. No dots, nothing to click while playing, no names. Built from the world map's parts
 * (zoom, detail, the two copies round the world) but not `WorldMap`, which is the map game's.
 */
function FillMap({
  world,
  area,
  tintOf,
  nameOf,
  handleRef,
  region,
  regionOf,
  found,
  latest,
  pulse,
  hard,
  missed,
  picked,
  onPick,
  homeArea,
  label,
  lettered = false,
  fixed = false,
}: FillMapProps) {
  const map = getMapGeometry(world);
  const { width, height, shapes, around } = map;
  const shapeById = useMemo(() => new Map(shapes.map((s) => [s.id, s])), [shapes]);
  const svgRef = useRef<SVGSVGElement>(null);
  const layerRef = useRef<SVGGElement>(null);
  const defsId = `fill-map${useId().replace(/[^\w-]/g, '')}`;
  const hatchId = `${defsId}-hatch`;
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
  const foundSet = useMemo(() => new Set(found), [found]);
  const missedSet = useMemo(() => new Set(missed), [missed]);

  /**
   * On every zoom frame, outside React: culls what is out of view, sizes rings, and picks a
   * ring or an outline for marked countries by their size on screen; places the picked name.
   */
  const update = useCallback(
    (view: MapView, rendered = false) => {
      viewRef.current = view;
      const svg = svgRef.current;
      if (!svg) return;
      showSecondCopy(svg, needsSecondCopy(view.transform, view.extent[1][0], around), true);
      if (rendered) culledRef.current = culledPaths(svg, shapeById);
      cull(culledRef.current, view.transform, view.extent);
      // Size unknown (jsdom): one map unit is one pixel.
      const scale = view.k * (view.pixelsPerUnit || 1);
      for (const mark of svg.querySelectorAll<SVGGElement>('[data-mark-for]')) {
        const shape = shapeById.get(mark.getAttribute('data-mark-for') ?? '');
        const small = !shape || looksWide(shape) * scale < SMALL_PX;
        mark.toggleAttribute('data-small', small);
        mark.querySelector('circle')?.setAttribute('r', String(RING_RADIUS / scale));
      }
      for (const pattern of svg.querySelectorAll('.fill-map__hatch')) {
        pattern.setAttribute('patternTransform', `rotate(45) scale(${1 / scale})`);
      }
      // The picked country's name, beside its ring, the same size at any zoom.
      const name = svg.querySelector<SVGTextElement>('.fill-map__name');
      if (name) {
        const t = view.transform;
        const x = Number(name.getAttribute('data-x'));
        const at = nearestX(x, t.invertX(width / 2), around);
        const [sx, sy] = t.apply([at, Number(name.getAttribute('data-y'))]);
        const offset = (RING_RADIUS + 4) / (view.pixelsPerUnit || 1);
        name.setAttribute(
          'transform',
          `translate(${sx + offset} ${sy}) scale(${1 / (view.pixelsPerUnit || 1)})`,
        );
      }
      for (const letters of svg.querySelectorAll<SVGTextElement>('[data-letters]')) {
        const shape = shapeById.get(letters.getAttribute('data-letters')!)!;
        const size = letteredSize(letters.textContent, shape, scale);
        letters.toggleAttribute('data-hidden', size === 0);
        if (size === 0) continue;
        const px = view.pixelsPerUnit || 1;
        const [x, y] = view.transform.apply(shape.labelPoint);
        letters.setAttribute('transform', `translate(${x} ${y}) scale(${size / 10 / px})`);
      }
    },
    [shapeById, width, around],
  );

  const home = useMemo(() => (homeArea ? projectBox(homeArea) : map.home), [homeArea, map]);
  const { detail, ...detailEvents } = useMapDetail({
    svgRef,
    layerRef,
    enabled: map.key === 'world',
  });
  // The printed-paper look (ADR 0048). In hard mode from what is drawn there: the one blank land,
  // never as fine as the detail of a country still to find, and the found ones on it.
  const paperLand = useMemo(() => {
    if (!hard) return landOf(shapes, detail);
    const known = shapes.filter((s) => foundSet.has(s.id) || missedSet.has(s.id));
    const finer = detail.size > 0 ? landOf(known, detail) : [];
    return [blankLand(world, shapes), ...finer];
  }, [hard, world, shapes, detail, foundSet, missedSet]);
  const { underRef, overRef, paper } = usePaper(map, paperLand);
  const zoom = useMapZoom(svgRef, layerRef, {
    mapKey: map.key,
    around,
    fixed,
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

  // A country just found out of view: the map moves only as far as needed (ADR 0044).
  const latestKey = latest?.key;
  const latestId = latest?.id;
  useEffect(() => {
    const shape = latestId ? shapeById.get(latestId) : undefined;
    if (!shape || latestKey === undefined) return;
    const { transform: t, extent } = viewRef.current;
    const [[left, top], [right, bottom]] = extent;
    const [lx, ly] = shape.labelPoint;
    const [x, y] = t.apply([nearestX(lx, t.invertX((left + right) / 2), around), ly]);
    if (x >= left && x <= right && y >= top && y <= bottom) return;
    zoom.nudge(shape.labelBounds);
  }, [latestKey, latestId, shapeById, zoom, around]);

  // A missed country picked at the end: into view, closer if it is small.
  const pickedKey = picked?.key;
  const pickedId = picked?.id;
  useEffect(() => {
    const shape = pickedId ? shapeById.get(pickedId) : undefined;
    if (!shape || pickedKey === undefined) return;
    const { k, pixelsPerUnit } = viewRef.current;
    const scale = k * (pixelsPerUnit || 1);
    if (looksWide(shape) * scale < SMALL_PX * 2) {
      zoom.zoomTo(shape.labelBounds, (SMALL_PX * 4) / Math.max(looksWide(shape), 1e-6));
    } else zoom.reveal(shape.labelBounds);
  }, [pickedKey, pickedId, shapeById, zoom]);

  const handleClick = (event: MouseEvent<SVGSVGElement>) => {
    if (!onPick) return;
    const target = event.target as Element;
    const id =
      target.closest('[data-id]')?.getAttribute('data-id') ??
      target.closest('[data-hatch-for]')?.getAttribute('data-hatch-for');
    if (id && missedSet.has(id)) onPick(id);
  };

  const clipId = (id: string) => `${defsId}-cells-${id}`;
  const fills = (s: MapShape) => shapeFills(s, detail.get(s.id), `url(#${clipId(s.id)})`);
  const coasts = (s: MapShape) => shapeCoasts(s, detail.get(s.id), `url(#${clipId(s.id)})`);
  /** A country's whole outline, as fine as it is drawn: a cut one's is in two parts. */
  const outline = (shape: MapShape): ShapePath[] => {
    const finer = detail.get(shape.id);
    if (!finer) return [{ d: shape.coast ?? shape.d }];
    if (!finer.clip) return [{ d: finer.fill }];
    return [
      { d: shape.coast ?? shape.d, clip: `url(#${clipId(shape.id)})` },
      { d: finer.coast ?? '' },
    ];
  };

  const classFor = (id: string) => {
    const tint = foundSet.has(id) ? tintOf(id) : undefined;
    return [
      'fill-map__shape',
      tint ? `fill-map__shape--found fill-map__shape--${tint}` : '',
      !tint && !area.has(id) ? 'fill-map__shape--outside' : '',
      id === latestId ? 'fill-map__shape--new' : '',
      missedSet.has(id) ? 'fill-map__shape--missed' : '',
    ]
      .filter(Boolean)
      .join(' ');
  };

  const renderShape = (shape: MapShape) => {
    const { id } = shape;
    const finer = detail.has(id);
    const key = finer ? `${id}-finer` : id;
    // Marked ones aren't culled: shown again, their animation would play again. Nor is finer
    // detail, which has islands far outside the shape's bounds (Easter Island), as in WorldMap.
    const culled = id === latestId || finer ? undefined : id;
    return [
      ...fills(shape).map(({ d, clip, piece }, i) => (
        <path
          key={`${key}-${i}`}
          d={d}
          data-id={id}
          data-cull={culled}
          clipPath={clip}
          className={`${classFor(id)}${piece ? ' map-detail-piece' : ''}`}
        />
      )),
      ...coasts(shape).map(({ d, clip }, i) => (
        <path
          key={`${key}-coast-${i}`}
          d={d}
          data-cull={culled}
          clipPath={clip}
          className={`${classFor(id)} map-detail-coast`}
        />
      )),
    ];
  };

  // Hard mode: only found and (at the end) missed countries have paths of their own, so
  // nothing gives the borders away (ADR 0044).
  const drawn = hard ? shapes.filter((s) => foundSet.has(s.id) || missedSet.has(s.id)) : shapes;
  const land = hard ? mergedLand(world, shapes) : null;
  const regionShape = useMemo(
    () => (hard && region && regionOf ? mergedRegion(world, region, regionOf) : null),
    [hard, region, regionOf, world],
  );
  const missedShapes = shapes.filter((s) => missedSet.has(s.id));
  const marks = [
    ...(latest && shapeById.has(latest.id) ? [{ ...latest, kind: 'new' }] : []),
    ...(pulse && shapeById.has(pulse.id) ? [{ ...pulse, kind: 'pulse' }] : []),
    ...(picked && shapeById.has(picked.id) ? [{ ...picked, kind: 'picked' }] : []),
  ];
  const pickedShape = picked ? shapeById.get(picked.id) : undefined;
  const cut = [...detail].filter(([, finer]) => finer.clip);

  const wholeWorld = (
    <>
      {land && (
        <path
          className={`fill-map__land${regionShape ? ' fill-map__land--outside' : ''}`}
          d={land.land}
        />
      )}
      {regionShape && <path className="fill-map__land" d={regionShape.land} />}
      {regionShape && <path className="fill-map__coast" d={regionShape.border} />}
      {land && <path className="fill-map__coast" d={land.coast} />}
      {drawn.map(renderShape)}
      {missedShapes.flatMap((shape) =>
        fills(shape).map(({ d, clip }, i) => (
          <path
            key={`hatch-${shape.id}-${i}`}
            d={d}
            clipPath={clip}
            data-hatch-for={shape.id}
            className="fill-map__hatching"
            fill={`url(#${hatchId})`}
          />
        )),
      )}
      <g data-fade="" aria-hidden="true" />
      {/* The country pointed at, drawn by FillMapPointer. */}
      <g className="fill-map__lift" />
      {marks.map(({ id, key, kind }) => {
        const shape = shapeById.get(id)!;
        return (
          // A new key each time, so the animation plays again.
          <g
            key={`${kind}-${id}-${key}`}
            data-mark-for={id}
            className={`fill-map__mark fill-map__mark--${kind}`}
          >
            {outline(shape).map(({ d, clip }, i) => (
              <path key={i} className="fill-map__outline" d={d} clipPath={clip} />
            ))}
            <circle className="fill-map__ring" cx={shape.labelPoint[0]} cy={shape.labelPoint[1]} />
          </g>
        );
      })}
    </>
  );

  return (
    <div className={`fill-map${onPick ? ' fill-map--end' : ''}`}>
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
            id={hatchId}
            className="fill-map__hatch"
            patternUnits="userSpaceOnUse"
            width={HATCH_SPACING}
            height={HATCH_SPACING}
            patternTransform="rotate(45)"
          >
            <rect className="fill-map__hatch-line" width={HATCH_LINE} height={HATCH_SPACING} />
          </pattern>
          {cut.map(([id, finer]) => (
            <clipPath key={id} id={clipId(id)}>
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
        {lettered && (
          // Outside the zoomed layer too, sized by `update`.
          <g className="fill-map__letters">
            {found.map(
              (id) =>
                shapeById.has(id) && (
                  <text key={id} data-letters={id} dy="0.33em">
                    {nameOf?.(id)}
                  </text>
                ),
            )}
          </g>
        )}
        {picked && pickedShape && (
          // Outside the zoomed layer, placed by `update`.
          <text
            key={picked.key}
            className="fill-map__name"
            data-x={pickedShape.labelPoint[0]}
            data-y={pickedShape.labelPoint[1]}
            dy="0.35em"
          >
            {picked.name}
          </text>
        )}
      </svg>
      <div ref={overRef} className="paper-map" aria-hidden="true" />
      {nameOf && (
        <FillMapPointer
          handleRef={handleRef}
          svgRef={svgRef}
          layerRef={layerRef}
          viewRef={viewRef}
          around={around}
          shapeById={shapeById}
          fills={fills}
          outline={outline}
          liftedAs={(id) => {
            const tint = foundSet.has(id) ? tintOf(id) : undefined;
            return tint && `fill-map__shape--${tint}`;
          }}
          named={(id) =>
            // A picked one has its name on the map already.
            id !== pickedId && (foundSet.has(id) || missedSet.has(id)) ? nameOf(id) : undefined
          }
        />
      )}
      {!fixed && (
        <ZoomButtons
          resetLabel={homeArea ? 'Show the whole region' : 'Show the whole map'}
          onZoomIn={zoom.zoomIn}
          onZoomOut={zoom.zoomOut}
          onReset={zoom.reset}
        />
      )}
    </div>
  );
}

export default FillMap;
