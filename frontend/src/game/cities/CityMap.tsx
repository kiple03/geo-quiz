import { geoCircle, geoContains } from 'd3-geo';
import { zoomIdentity } from 'd3-zoom';
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import type { LonLat } from '../../data/cities';
import type { WorldTopology } from '../../data/types';
import { cull, culledPaths, showSecondCopy } from '../../map/cull';
import { shapeCoasts, shapeFills } from '../../map/detail';
import {
  EARTH_RADIUS_KM,
  geoShapeOf,
  getMapGeometry,
  MAP_WIDTH,
  projectBox,
  toLonLat,
  toMapPoint,
  type GeoBox,
  type MapBounds,
  type MapShape,
} from '../../map/geometry';
import { ARROW_KEYS } from '../../map/keyboardNav';
import { landOf } from '../../map/paper/land';
import { inPixels } from '../../map/paper/sheet';
import { usePaper } from '../../map/paper/usePaper';
import { PHONE_START, resetLabelOf } from '../../map/phoneWorld';
import { useMapDetail } from '../../map/useMapDetail';
import { useMapZoom, type MapView } from '../../map/useMapZoom';
import { needsSecondCopy, nearestX, onFirstCopy, shortWay, unionBounds } from '../../map/wrap';
import ZoomButtons from '../../map/ZoomButtons';
import '../../map/WorldMap.css';

/** Something at a place, as large at every zoom. */
export interface CityMark {
  at: LonLat;
  kind: 'marker' | 'miss' | 'found' | 'city' | 'number-right' | 'number-wrong';
  label?: string;
  /** A finished round's city that is picked out. */
  on?: boolean;
}

/** Everything within `km` of a place. */
export interface CityArea {
  at: LonLat;
  km: number;
  kind: 'marker' | 'found' | 'missed' | 'city';
}

/** What the player does on the map; left out on one that is only looked at. */
export interface CityPlacing {
  /** What to find, for screen readers. */
  description: string;
  /** The marker, or where the arrow keys take it from: the last guess. */
  marker: LonLat | null;
  from: LonLat | null;
  /** Undefined while the answer is shown. */
  onPlace?: (at: LonLat) => void;
  /** Enter or Space: guess, or go on. */
  onEnter: () => void;
  nameOf: (id: string) => string;
}

interface CityMapProps {
  world: WorldTopology;
  /** What it starts on: a region, or the whole map. */
  homeArea?: GeoBox;
  /** The question on it: another one zooms out for it (ADR 0062). */
  question?: number;
  /** The countries of the round's region, the others being quieter; undefined for all. */
  inPlay?: ReadonlySet<string>;
  /** The city's country, once the answer is shown. */
  shownCountry?: { id: string; found: boolean };
  marks: readonly CityMark[];
  areas?: readonly CityArea[];
  placing?: CityPlacing;
  /** Places brought into view whenever they change. */
  show?: readonly LonLat[];
  /** A click or tap on a number (its place in `marks`), or on none. */
  onPickMark?: (index: number | null) => void;
}

/** No marker nearer the poles: the map ends soon after, and there is no city. */
const MOST_LAT = 80;
/** A tap this close to a number (px) is on it. */
const NUMBER_REACH = 22;
/** Between a mark and its label, px; and what a label needs beside its text. */
const LABEL_GAP = 13;
const LABEL_ROOM = 24;
/** How far an arrow key moves the marker, px; with Shift. */
const KEY_STEP = 24;
const KEY_SMALL_STEP = 4;
/** Kept in view round a shown place, map units. */
const SHOWN_ROOM = 4;

/** To about 100 m, so that what is saved is what was seen. */
const rounded = (n: number) => Math.round(n * 1000) / 1000;

const placeAt = (x: number, y: number): LonLat => {
  const [lon, lat] = toLonLat([x, y]);
  return [rounded(lon), rounded(Math.max(-MOST_LAT, Math.min(MOST_LAT, lat)))];
};

/** The outline of everything within `km` of a place, in map units. */
function circlePath(at: LonLat, km: number): string {
  const [x0] = toMapPoint(at);
  const radius = (km / EARTH_RADIUS_KM) * (180 / Math.PI);
  const ring = geoCircle().center(at).radius(radius).precision(2)().coordinates[0];
  let d = '';
  let before = 0;
  ring.forEach(([lon, lat], i) => {
    const x = x0 + (shortWay(lon - at[0], 360) * MAP_WIDTH) / 360;
    const y = toMapPoint([0, lat])[1];
    // Round a pole it isn't closed on the map: broken where it goes on at the other side.
    const jump = i > 0 && Math.abs(x - before) > MAP_WIDTH / 2;
    d += `${i === 0 || jump ? 'M' : 'L'}${x.toFixed(4)} ${y.toFixed(4)}`;
    before = x;
  });
  return d;
}

/** The country a place is in, if any. */
function countryAt(world: WorldTopology, shapes: readonly MapShape[], at: LonLat) {
  const [x, y] = toMapPoint(at);
  return shapes.find(({ id, bounds: [[x0, y0], [x1, y1]] }) => {
    if (y < y0 || y > y1 || nearestX(x, (x0 + x1) / 2) < x0 || nearestX(x, (x0 + x1) / 2) > x1)
      return false;
    const shape = geoShapeOf(world, id);
    return shape !== undefined && geoContains(shape, at);
  })?.id;
}

const degrees = ([lon, lat]: LonLat) =>
  `${Math.round(Math.abs(lat))}° ${lat < 0 ? 'south' : 'north'}, ` +
  `${Math.round(Math.abs(lon))}° ${lon < 0 ? 'west' : 'east'}`;

/**
 * Find the city's map (ADR 0078): the game's paper map, with a marker anywhere on it rather than
 * an answer by country. It stays from question to question, so the world is drawn once a round.
 */
function CityMap({
  world,
  homeArea,
  question = 0,
  inPlay,
  shownCountry,
  marks,
  areas = [],
  placing,
  show,
  onPickMark,
}: CityMapProps) {
  const map = getMapGeometry(world);
  const { width, height, shapes, around } = map;
  const shapeById = useMemo(() => new Map(shapes.map((s) => [s.id, s])), [shapes]);
  const svgRef = useRef<SVGSVGElement>(null);
  const layerRef = useRef<SVGGElement>(null);
  const descriptionId = useId();
  // For url(#...): only letters, digits, - and _.
  const clipId = `city-map${useId().replace(/[^\w-]/g, '')}`;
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

  /** Outside React, on every frame of a zoom. `rendered`: React may have changed the elements. */
  const update = useCallback(
    (view: MapView, rendered = false) => {
      viewRef.current = view;
      const svg = svgRef.current;
      if (!svg) return;
      const { transform: t, extent } = view;
      showSecondCopy(svg, needsSecondCopy(t, extent[1][0], around), true);
      if (rendered) culledRef.current = culledPaths(svg, shapeById);
      cull(culledRef.current, t, extent);
      const px = view.pixelsPerUnit || 1;
      const middle = t.invertX(width / 2);
      for (const mark of svg.querySelectorAll<SVGGElement>('[data-x]')) {
        const x = nearestX(Number(mark.dataset.x), middle, around);
        const [sx, sy] = t.apply([x, Number(mark.dataset.y)]);
        mark.setAttribute('transform', `translate(${sx} ${sy}) scale(${1 / px})`);
        const label = mark.querySelector<SVGTextElement>('.city-label');
        if (!label) continue;
        // Measuring makes the browser lay the page out: not on every frame.
        if (rendered) label.dataset.width = String(label.getComputedTextLength?.() ?? 0);
        // One that would run off the right side goes to the left of its mark.
        const left = (extent[1][0] - sx) * px < Number(label.dataset.width) + LABEL_ROOM;
        label.setAttribute('text-anchor', left ? 'end' : 'start');
        label.setAttribute('x', String(left ? -LABEL_GAP : LABEL_GAP));
      }
    },
    [shapeById, width, around],
  );

  const home = useMemo(() => (homeArea ? projectBox(homeArea) : map.home), [homeArea, map]);
  const { detail, ...detailEvents } = useMapDetail({ svgRef, layerRef });
  const land = useMemo(() => landOf(shapes, detail), [shapes, detail]);
  const { underRef, overRef, paper } = usePaper(map, land);
  const zoom = useMapZoom(svgRef, layerRef, {
    mapKey: map.key,
    width,
    height,
    around,
    initialView: 'home',
    home,
    roams: homeArea === PHONE_START,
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
  // Also after every render, in case React has just added marks.
  useLayoutEffect(() => update(viewRef.current, true));

  const askedRef = useRef(question);
  useEffect(() => {
    if (askedRef.current === question) return;
    askedRef.current = question;
    zoom.nextQuestion();
  }, [question, zoom]);

  // A string, so a new array with the same places doesn't move the map again.
  const shown = show?.map((at) => at.join(' ')).join(',');
  useEffect(() => {
    if (!shown) return;
    const bounds = unionBounds(
      shown.split(',').map((at) => roomRound(toMapPoint(at.split(' ').map(Number) as LonLat))),
      around,
    );
    if (bounds) zoom.reveal(bounds);
  }, [shown, zoom, around]);

  const handleClick = (event: MouseEvent<SVGSVGElement>) => {
    // Null where the browser can't tell (jsdom).
    const matrix = layerRef.current?.getScreenCTM?.();
    if (!matrix) return;
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    if (onPickMark) {
      // Numbers crowd together, so it goes to the nearest one, not to the one drawn on top.
      let nearest: number | null = null;
      let distance = NUMBER_REACH / matrix.a;
      marks.forEach((mark, i) => {
        const [x, y] = toMapPoint(mark.at);
        const d = Math.hypot(nearestX(x, at.x, around) - at.x, y - at.y);
        if (d <= distance) [nearest, distance] = [i, d];
      });
      onPickMark(nearest);
    }
    placing?.onPlace?.(placeAt(onFirstCopy(at.x, around), at.y));
  };

  const [announcement, setAnnouncement] = useState('');
  // Enter or Space pressed down here: it counts when it is released, or a held key would guess
  // and go straight on.
  const enterRef = useRef<string | null>(null);

  const moveMarker = (direction: 'up' | 'down' | 'left' | 'right', step: number) => {
    if (!placing?.onPlace) return;
    const { transform: t, pixelsPerUnit } = viewRef.current;
    const start = placing.marker ?? placing.from;
    let [x, y] = start ? toMapPoint(start) : t.invert([width / 2, height / 2]);
    // The first press only shows it, in the middle of the view.
    if (start) {
      const units = step / (t.k * (pixelsPerUnit || 1));
      if (direction === 'left') x -= units;
      if (direction === 'right') x += units;
      if (direction === 'up') y -= units;
      if (direction === 'down') y += units;
    }
    const at = placeAt(onFirstCopy(x, around), y);
    placing.onPlace(at);
    zoom.nudge(roomRound(toMapPoint(at), 0));
    const country = countryAt(world, shapes, at);
    setAnnouncement(`${country ? placing.nameOf(country) : 'Sea'}, ${degrees(at)}`);
  };

  const handleKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    // The browser's own shortcuts.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const direction = ARROW_KEYS[event.key];
    if (direction) moveMarker(direction, event.shiftKey ? KEY_SMALL_STEP : KEY_STEP);
    else if (event.key === 'Enter' || event.key === ' ') {
      if (!event.repeat) enterRef.current = event.key;
    } else if (event.key === '+' || event.key === '=') {
      zoom.zoomIn();
      if (placing?.marker) zoom.nudge(roomRound(toMapPoint(placing.marker), 0));
    } else if (event.key === '-') zoom.zoomOut();
    else if (event.key === '0') zoom.reset();
    else return;
    event.preventDefault();
  };
  const handleKeyUp = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key !== enterRef.current) return;
    enterRef.current = null;
    placing?.onEnter();
  };

  // The marks drawn last are on top: the one picked out.
  const drawn = marks
    .map((mark, index) => ({ mark, index }))
    .sort((a, b) => Number(a.mark.on ?? false) - Number(b.mark.on ?? false));

  return (
    <div className="world-map">
      <div ref={underRef} className="paper-map" aria-hidden="true" />
      <svg
        ref={svgRef}
        className={`world-map__svg${placing?.onPlace ? ' city-map--placing' : ''}`}
        viewBox={`0 0 ${width} ${height}`}
        onClick={handleClick}
        {...(placing
          ? {
              // Screen readers pass the arrow keys to it (ADR 0005).
              role: 'application',
              'aria-label': map.label,
              'aria-describedby': descriptionId,
              tabIndex: 0,
              onKeyDown: handleKeyDown,
              onKeyUp: handleKeyUp,
              onBlur: () => (enterRef.current = null),
              'data-autofocus': true,
            }
          : // The log beside it says the same.
            { 'aria-hidden': true, focusable: false })}
      >
        <defs>
          {[...detail].map(
            ([id, finer]) =>
              finer.clip && (
                <clipPath key={id} id={`${clipId}-${id}`}>
                  <path d={finer.clip} clipRule="evenodd" />
                </clipPath>
              ),
          )}
        </defs>
        {/* d3-zoom sets this group's transform; React never does. */}
        <g ref={layerRef}>
          {[0, 1].map((copy) => (
            // The second is hidden while the view doesn't reach it (`update`).
            <g key={copy} data-copy={copy} transform={copy ? `translate(${width})` : undefined}>
              <Countries
                shapes={shapes}
                detail={detail}
                clipId={clipId}
                inPlay={inPlay}
                shownId={shownCountry?.id}
                found={shownCountry?.found}
              />
              {/* The shapes the detail replaces fade out here (useMapDetail), never React's. */}
              <g data-fade="" aria-hidden="true" />
            </g>
          ))}
          {areas.map((area, i) => (
            <Area key={i} {...area} />
          ))}
        </g>
        {drawn.map(({ mark, index }) => (
          <Mark key={`${index}-${mark.kind}`} mark={mark} number={index + 1} />
        ))}
      </svg>
      <div ref={overRef} className="paper-map" aria-hidden="true" />
      {placing && (
        <>
          <p id={descriptionId} className="visually-hidden">
            {placing.description}. Use the arrow keys to move your marker, with Shift for small
            steps, and Enter to guess. Plus and minus zoom.
          </p>
          {/* Where the keyboard's marker is. */}
          <p className="visually-hidden" aria-live="polite">
            {announcement}
          </p>
        </>
      )}
      <ZoomButtons
        resetLabel={resetLabelOf(homeArea)}
        onZoomIn={zoom.zoomIn}
        onZoomOut={zoom.zoomOut}
        onReset={zoom.reset}
      />
    </div>
  );
}

/** Bounds of a point with some room round it. */
const roomRound = ([x, y]: [number, number], room = SHOWN_ROOM): MapBounds => [
  [x - room, y - room],
  [x + room, y + room],
];

interface CountriesProps {
  shapes: readonly MapShape[];
  detail: ReturnType<typeof useMapDetail>['detail'];
  clipId: string;
  inPlay: ReadonlySet<string> | undefined;
  shownId: string | undefined;
  found: boolean | undefined;
}

/** Every country. Memoized: a new marker doesn't draw them again. */
const Countries = memo(function Countries({
  shapes,
  detail,
  clipId,
  inPlay,
  shownId,
  found,
}: CountriesProps) {
  return shapes.flatMap((shape) => {
    const { id } = shape;
    const finer = detail.get(id);
    const clip = `url(#${clipId}-${id})`;
    // As in WorldMap: detail has islands far outside the shape's bounds, so it is never culled,
    // and has keys of its own, as React doesn't know that the shape's paths may be hidden.
    const key = finer ? `${id}-finer` : id;
    const cullId = finer ? undefined : id;
    const className = [
      'world-map__shape',
      inPlay && !inPlay.has(id) ? 'world-map__shape--neutral' : 'world-map__shape--country',
      id === shownId && `city-country city-country--${found ? 'found' : 'missed'}`,
    ]
      .filter(Boolean)
      .join(' ');
    return [
      ...shapeFills(shape, finer, clip).map(({ d, clip, piece }, i) => (
        <path
          key={`${key}-${i}`}
          d={d}
          data-id={id}
          data-cull={cullId}
          clipPath={clip}
          className={piece ? `${className} map-detail-piece` : className}
        />
      )),
      ...shapeCoasts(shape, finer, clip).map(({ d, clip }, i) => (
        <path
          key={`${key}-coast-${i}`}
          d={d}
          data-cull={cullId}
          clipPath={clip}
          className={`${className} map-detail-coast`}
        />
      )),
    ];
  });
});

/**
 * On every copy of the map, and beside them: it may cross the map's cut. Memoized, as results have
 * ten that never change, and are drawn at every row pointed at.
 */
const Area = memo(function Area({ at, km, kind }: CityArea) {
  const d = circlePath(at, km);
  const ref = useRef<SVGGElement>(null);
  // Safari paints only a corner of a new path in the zoomed layer, but all of one that changes.
  useLayoutEffect(() => {
    for (const path of ref.current?.querySelectorAll('path') ?? []) {
      path.getBoundingClientRect();
      path.setAttribute('d', path.getAttribute('d') ?? '');
    }
  }, []);
  return (
    <g ref={ref}>
      {[-1, 0, 1, 2].map((copy) => (
        <path
          key={copy}
          className={`city-area city-area--${kind}`}
          d={d}
          transform={`translate(${copy * MAP_WIDTH})`}
        />
      ))}
    </g>
  );
});

/** In screen px; `update` puts it in its place. */
function Mark({ mark: { at, kind, label, on }, number }: { mark: CityMark; number: number }) {
  const [x, y] = toMapPoint(at);
  return (
    <g
      data-x={x}
      data-y={y}
      className={`city-mark city-mark--${kind}${on ? ' city-mark--on' : ''}`}
      aria-hidden="true"
    >
      {kind === 'number-right' || kind === 'number-wrong' ? (
        <>
          <circle className="city-number" r={10} />
          <text className="city-number-text" y={4}>
            {number}
          </text>
        </>
      ) : kind === 'marker' ? (
        <circle className="city-marker-dot" r={4} />
      ) : (
        <>
          <circle className="city-pin-ring" r={7} />
          <circle className="city-pin-dot" r={kind === 'city' ? 3 : 2.4} />
        </>
      )}
      {label && (
        <text className="city-label" y={5}>
          {label}
        </text>
      )}
    </g>
  );
}

export default CityMap;
