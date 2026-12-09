import { zoomTransform } from 'd3-zoom';
import {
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
import type { WorldTopology } from '../data/types';
import { getMapGeometry, projectBox, type GeoBox, type MapBounds, type MapShape } from './geometry';
import { ARROW_KEYS, nearestTo, nextInDirection } from './keyboardNav';
import { useMapZoom, type MapView } from './useMapZoom';
import './WorldMap.css';

/**
 * How a shape is marked: `correct` = clicked and right, `wrong` = clicked and wrong,
 * `reveal` = the right answer, shown after a wrong click. `past-correct` and
 * `past-wrong` are softer versions for earlier answers that stay on the map.
 */
export type MapHighlight = 'asked' | 'correct' | 'wrong' | 'reveal' | 'past-correct' | 'past-wrong';

/** Smallest shape (viewBox units², about px² on a desktop screen) that is easy to hit. */
const MIN_CLICKABLE_AREA = 5;
/** Zoom level a player can be expected to reach without hunting for a country. */
const MARKER_ZOOM = 8;

/**
 * Clickable shapes smaller than this also get a round marker: even at `MARKER_ZOOM`
 * they would be under `MIN_CLICKABLE_AREA`. That covers microstates and small islands
 * such as Vatican City, Monaco and Tuvalu (ADR 0004).
 */
export const MARKER_MAX_AREA = MIN_CLICKABLE_AREA / MARKER_ZOOM ** 2;

/** Marker radius in viewBox units, unless CSS sets `--marker-radius` on the map. */
const DEFAULT_MARKER_RADIUS = 5;

/**
 * A marker is hidden once its shape is this wide on screen (px): big enough to click by
 * itself. This also separates neighbouring markers (Saint Martin's two halves) when
 * zoomed in far enough.
 */
const MARKER_HIDE_SIZE = 5;

/** Rings are this many times a marker's radius, so a ring fits around a marker. */
const RING_SCALE = 2.5;

/** A ring is hidden once its shape is this wide on screen (px): easy to spot by itself. */
const RING_HIDE_SIZE = 24;

/** A point in the map's viewBox units. */
export type MapPoint = [number, number];

/**
 * Where the player answered, marked on the map (ADR 0018, Quiz page): a pin, and for a
 * miss a dashed line to the right country's nearest edge with a label ("140 km off").
 * They keep their size on screen at any zoom. A miss without `edge` has only the label
 * (e.g. when the short way there crosses the edge of the map).
 */
export interface AnswerMark {
  point: MapPoint;
  correct: boolean;
  miss?: { edge?: MapPoint; label: string };
}

/** Answer mark sizes, in screen px. */
const PIN_RADIUS = 8;
const LABEL_GAP = 16;
/** Kept between the miss label and the map's edge, px. */
const LABEL_MARGIN = 6;

/** Highlights that show a found country (green, hatched) or a missed one (red hatching). */
const HATCHED: Partial<Record<MapHighlight, 'ok' | 'wrong'>> = {
  correct: 'ok',
  reveal: 'ok',
  'past-correct': 'ok',
  'past-wrong': 'wrong',
};

/** Hatching: one line this wide every this many px, at any zoom. */
const HATCH_SPACING = 5;
const HATCH_LINE = 1.2;

/** Read out by screen readers after the map's name (ADR 0005). */
const KEYBOARD_HELP =
  'Use the arrow keys to move between countries and Enter to choose one. Plus and minus zoom.';

/**
 * The country the keyboard cursor was last on. Like the zoom, it carries over to the next
 * question's map (`initialView: 'previous'`), so arrow keys continue from there.
 */
let rememberedCursor: string | null = null;

interface WorldMapProps {
  world: WorldTopology;
  /** Shapes the player can click. All others are drawn as neutral land. */
  clickableIds: ReadonlySet<string>;
  highlights?: Readonly<Partial<Record<string, MapHighlight>>>;
  /**
   * Omit to make the whole map read-only (e.g. while feedback is shown). `point` is
   * where the player clicked, or the country's `labelPoint` when chosen with the keyboard.
   */
  onCountryClick?: (id: string, point: MapPoint) => void;
  /** The pin, and for a miss the distance line, of the answer just given. */
  answer?: AnswerMark;
  /**
   * Shapes to bring into view, e.g. the right answer after a wrong click. The map pans,
   * and zooms out if needed, whenever this list changes. Only each shape's main part
   * (its label's area): all of France would zoom out to French Guiana. Rings
   * (`ringIds`) still show the small parts, and the answer's pin and miss line (`answer`)
   * are kept in view too, as the line may end at a far part.
   */
  revealIds?: readonly string[];
  /**
   * Shapes to circle, so they can be found even when tiny (e.g. the right answer after a
   * wrong click). A ring is hidden while its shape is big enough on screen to see.
   */
  ringIds?: readonly string[];
  /**
   * `'previous'` keeps the view of the last map shown (e.g. the previous question);
   * `'home'` starts on `homeArea`, or the whole map.
   */
  initialView?: 'home' | 'previous';
  /**
   * The area the map starts on (with `initialView: 'home'`) and the reset button and
   * the 0 key return to, e.g. a region. The whole map if omitted.
   */
  homeArea?: GeoBox;
  /** What to do on the map, e.g. "Find Norway". Screen readers read it with the map. */
  description?: string;
  /** How a shape is announced when the keyboard cursor moves onto it. Defaults to its id. */
  nameOf?: (id: string) => string;
  /**
   * Marks the map as where focus goes when a new question starts (`data-autofocus`,
   * see RoundView), so keyboard players can keep using the arrow keys.
   */
  focusTarget?: boolean;
}

const num = (el: Element, name: string) => Number(el.getAttribute(name));

/**
 * The part of the map the player sees, in screen px from the viewBox's corner. The SVG
 * keeps its aspect ratio ("meet", centred), so a box of another shape (a phone held
 * upright) also shows map beyond the viewBox, above and below or left and right.
 */
function visibleArea(svg: SVGSVGElement, pixelsPerUnit: number) {
  const width = svg.viewBox.baseVal.width * pixelsPerUnit;
  const height = svg.viewBox.baseVal.height * pixelsPerUnit;
  const box = svg.getBoundingClientRect();
  const extraX = Math.max(0, (box.width - width) / 2);
  const extraY = Math.max(0, (box.height - height) / 2);
  return { minX: -extraX, maxX: width + extraX, minY: -extraY, maxY: height + extraY };
}

/**
 * Puts the answer mark (pin, miss line, label) where the current zoom shows its points,
 * at the same size on screen at any zoom: drawn in px, scaled by 1 / `pixelsPerUnit`
 * into viewBox units, outside the zoomed layer. The mark's points are in its `data-*`.
 */
function placeAnswerMark(svg: SVGSVGElement, pixelsPerUnit: number) {
  const mark = svg.querySelector('.world-map__answer');
  if (!mark) return;
  const t = zoomTransform(svg);
  const [x, y] = t.apply([num(mark, 'data-x'), num(mark, 'data-y')]);
  const unscale = `scale(${1 / pixelsPerUnit})`;
  mark
    .querySelector('.world-map__pin')
    ?.setAttribute('transform', `translate(${x} ${y}) ${unscale}`);

  const label = mark.querySelector<SVGTextElement>('.world-map__miss-label');
  if (!label) return;
  // The line to the edge, in screen px from the pin; none (length 0) without an edge.
  let dx = 0;
  let dy = 0;
  const miss = mark.querySelector('.world-map__miss');
  if (miss) {
    const [ex, ey] = t.apply([num(mark, 'data-edge-x'), num(mark, 'data-edge-y')]);
    dx = (ex - x) * pixelsPerUnit;
    dy = (ey - y) * pixelsPerUnit;
  }
  const length = Math.hypot(dx, dy);
  if (miss) {
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    miss.setAttribute('transform', `translate(${x} ${y}) rotate(${angle}) ${unscale}`);
    miss.querySelector('.world-map__miss-line')?.setAttribute('x2', String(length));
    miss.querySelector('.world-map__miss-end')?.setAttribute('cx', String(length));
    // The mask's area and the rect that grows in it reach past the end dot.
    miss.querySelector('.world-map__miss-reveal')?.setAttribute('width', String(length + 20));
    miss.querySelector('mask')?.setAttribute('width', String(length + 40));
  }

  // The label sits behind the pin, away from the line; where that runs off the map, it
  // goes above (or below) the pin instead. Then it is kept inside the map, as long as
  // the pin is in view: zoomed away from the pin, the label goes with it.
  const ux = length ? dx / length : 1;
  const uy = length ? dy / length : 0;
  const width =
    typeof label.getComputedTextLength === 'function' ? label.getComputedTextLength() : 0;
  const pinX = x * pixelsPerUnit;
  const pinY = y * pixelsPerUnit;
  const { minX, maxX, minY, maxY } = visibleArea(svg, pixelsPerUnit);
  let left = -ux * LABEL_GAP - (ux > 0 ? width : 0);
  let baseline = -uy * LABEL_GAP + 5;
  const fits = (l: number) =>
    pinX + l >= minX + LABEL_MARGIN && pinX + l + width <= maxX - LABEL_MARGIN;
  const pinInView = pinX >= minX && pinX <= maxX && pinY >= minY && pinY <= maxY;
  if (pinInView && !fits(left)) {
    left = -width / 2;
    baseline = pinY - LABEL_GAP - 14 > minY + LABEL_MARGIN ? -LABEL_GAP : LABEL_GAP + 12;
  }
  if (pinInView) {
    left = Math.min(Math.max(left, minX + LABEL_MARGIN - pinX), maxX - LABEL_MARGIN - width - pinX);
    baseline = Math.min(
      Math.max(baseline, minY + LABEL_MARGIN + 12 - pinY),
      maxY - LABEL_MARGIN - pinY,
    );
  }
  label.setAttribute('x', String(left));
  label.setAttribute('y', String(baseline));
  label.setAttribute('transform', `translate(${x} ${y}) ${unscale}`);
}

/** The smallest bounds that contain all the given shapes, or null if there are none. */
function unionBounds(boxes: readonly MapBounds[]): MapBounds | null {
  if (boxes.length === 0) return null;
  return boxes.reduce<MapBounds>(
    ([[x0, y0], [x1, y1]], [[a0, b0], [a1, b1]]) => [
      [Math.min(x0, a0), Math.min(y0, b0)],
      [Math.max(x1, a1), Math.max(y1, b1)],
    ],
    boxes[0],
  );
}

/**
 * The world map as SVG, one `<path>` per shape (ADR 0002), with zoom and pan (ADR 0004).
 * It only draws and reports clicks; what a click means is up to the game mode using it.
 */
function WorldMap({
  world,
  clickableIds,
  highlights = {},
  onCountryClick,
  answer,
  revealIds,
  ringIds = [],
  initialView = 'home',
  homeArea,
  description,
  nameOf = (id) => id,
  focusTarget = false,
}: WorldMapProps) {
  const { width, height, sphere, shapes } = getMapGeometry(world);
  const svgRef = useRef<SVGSVGElement>(null);
  const layerRef = useRef<SVGGElement>(null);
  const descriptionId = useId();
  // For url(#...): only letters, digits, - and _.
  const defsId = `world-map${useId().replace(/[^\w-]/g, '')}`;
  const hatchId = (kind: 'ok' | 'wrong') => `${defsId}-hatch-${kind}`;
  const missMaskId = `${defsId}-miss`;

  const shapeById = useMemo(() => new Map(shapes.map((s) => [s.id, s])), [shapes]);

  // The keyboard cursor: null until the player first presses an arrow key, so mouse
  // and touch players never see it. A remembered cursor from another map (e.g. with
  // other clickable shapes) is ignored.
  const [cursorId, setCursorId] = useState<string | null>(() =>
    initialView === 'previous' && rememberedCursor && clickableIds.has(rememberedCursor)
      ? rememberedCursor
      : null,
  );
  const [announcement, setAnnouncement] = useState('');
  // Enter or Space pressed down on the map; the answer is sent when it is released.
  const answerKeyRef = useRef<string | null>(null);
  const viewRef = useRef<MapView>({ k: 1, pixelsPerUnit: 0 });

  /**
   * Sizes markers and rings for the current view (ADR 0004). They keep the same size on
   * screen, so their radius shrinks as the map zooms in, and they are hidden once their
   * shape is big enough on screen to see and click by itself. Done here rather than in
   * CSS, because Safari does not support the CSS `r` property.
   */
  const updateOverlays = useCallback(
    (view: MapView) => {
      viewRef.current = view;
      const svg = svgRef.current;
      if (!svg) return;
      const { k, pixelsPerUnit } = view;
      // Size unknown (jsdom): treat one map unit as one pixel.
      const scale = k * (pixelsPerUnit || 1);
      const radius =
        parseFloat(getComputedStyle(svg).getPropertyValue('--marker-radius')) ||
        DEFAULT_MARKER_RADIUS;

      const overlays = [
        { selector: '.world-map__marker', idAttr: 'data-id', r: radius, hideAt: MARKER_HIDE_SIZE },
        {
          selector: '.world-map__ring',
          idAttr: 'data-ring-for',
          r: radius * RING_SCALE,
          hideAt: RING_HIDE_SIZE,
        },
      ];
      for (const { selector, idAttr, r, hideAt } of overlays) {
        for (const el of svg.querySelectorAll(selector)) {
          // How wide the shape is on screen, in px (as if it were a square).
          const area = shapeById.get(el.getAttribute(idAttr) ?? '')?.area ?? 0;
          const size = Math.sqrt(area) * scale;
          el.setAttribute('r', String(r / k));
          if (size >= hideAt) el.setAttribute('display', 'none');
          else el.removeAttribute('display');
        }
      }

      // Hatching is drawn in map units: shrink it as the map zooms, so it stays fine.
      for (const pattern of svg.querySelectorAll('.world-map__hatch')) {
        pattern.setAttribute('patternTransform', `rotate(45) scale(${1 / scale})`);
      }
      placeAnswerMark(svg, pixelsPerUnit || 1);
    },
    [shapeById],
  );
  const home = useMemo(() => homeArea && projectBox(world, homeArea), [world, homeArea]);
  const zoom = useMapZoom(svgRef, layerRef, {
    width,
    height,
    initialView,
    home,
    onZoom: updateOverlays,
  });
  // Also after every render, in case React has just added markers or rings.
  useLayoutEffect(() => updateOverlays(viewRef.current));

  // A string, so a new array with the same ids does not move the map again.
  const revealKey = revealIds?.join(',');
  // The answer's pin and the end of its miss line, as a string for the same reason.
  const answerPoints = [answer?.point, answer?.miss?.edge].filter((p) => p !== undefined);
  const answerKey = answerPoints.map((p) => p.join(' ')).join(',');
  useEffect(() => {
    if (!revealKey) return;
    const ids = new Set(revealKey.split(','));
    const points: MapBounds[] = answerKey
      ? answerKey.split(',').map((p) => {
          const [x, y] = p.split(' ').map(Number);
          return [
            [x, y],
            [x, y],
          ];
        })
      : [];
    const bounds = unionBounds([
      ...shapes.filter((s) => ids.has(s.id)).map((s) => s.labelBounds),
      ...points,
    ]);
    if (bounds) zoom.reveal(bounds);
  }, [revealKey, answerKey, shapes, zoom]);

  // Countries the cursor can visit: every clickable shape, at its label point.
  const navPoints = useMemo(
    () =>
      shapes
        .filter((s) => clickableIds.has(s.id))
        .map(({ id, labelPoint: [x, y] }) => ({ id, x, y })),
    [shapes, clickableIds],
  );

  const moveCursor = (id: string) => {
    setCursorId(id);
    rememberedCursor = id;
    setAnnouncement(nameOf(id));
    // The main part only: revealing all of France would zoom out to French Guiana.
    const shape = shapeById.get(id);
    if (shape) zoom.reveal(shape.labelBounds);
  };

  const handleKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    // Leave browser shortcuts alone: Ctrl/Cmd with +, - or 0 zooms the page, and
    // Alt/Cmd with an arrow goes back or forward.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const direction = ARROW_KEYS[event.key];
    if (direction) {
      event.preventDefault(); // no page scrolling
      const from = navPoints.find((p) => p.id === cursorId);
      let next;
      if (from) {
        next = nextInDirection(navPoints, from, direction);
      } else {
        // First arrow press: start at the country nearest the middle of the view.
        const [x, y] = zoomTransform(event.currentTarget).invert([width / 2, height / 2]);
        next = nearestTo(navPoints, x, y);
      }
      if (next) moveCursor(next.id);
      return;
    }
    switch (event.key) {
      case 'Enter':
      case ' ':
        // Answer on release, not here: after the answer, focus moves to the "Next
        // question" button, which would then get the auto-repeat of a held key (or,
        // for Space, possibly its release) and skip the feedback.
        event.preventDefault();
        if (!event.repeat) answerKeyRef.current = event.key;
        return;
      case '+':
      case '=':
        zoom.zoomIn();
        break;
      case '-':
        zoom.zoomOut();
        break;
      case '0':
        zoom.reset();
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  const handleKeyUp = (event: KeyboardEvent<SVGSVGElement>) => {
    // Only a key that was also pressed down here: Enter on "Next question" brings
    // focus back to the map before the key is released, and must not answer.
    if (event.key !== answerKeyRef.current) return;
    answerKeyRef.current = null;
    const shape = cursorId ? shapeById.get(cursorId) : undefined;
    if (shape && clickableIds.has(shape.id)) onCountryClick?.(shape.id, shape.labelPoint);
  };

  // Highlighted shapes go last, so their outline is drawn on top of their neighbours'.
  const plain = shapes.filter((s) => !highlights[s.id]);
  // Earlier answers first, so the current one's outline is drawn over its neighbours.
  const isPast = (s: MapShape) => highlights[s.id]?.startsWith('past-') ?? false;
  const highlighted = shapes
    .filter((s) => highlights[s.id])
    .sort((a, b) => Number(isPast(b)) - Number(isPast(a)));
  const markers = shapes.filter((s) => clickableIds.has(s.id) && s.area < MARKER_MAX_AREA);
  const rings = shapes.filter((s) => ringIds.includes(s.id));
  // The cursor is an outline on the shape, plus a ring while the shape is small.
  const cursorShape = cursorId ? shapeById.get(cursorId) : undefined;

  const classesFor = (id: string, base: string) => {
    const clickable = clickableIds.has(id);
    const highlight = highlights[id];
    return [
      base,
      clickable ? 'world-map__shape--country' : 'world-map__shape--neutral',
      clickable && onCountryClick ? 'world-map__shape--clickable' : '',
      highlight ? `world-map__shape--${highlight}` : '',
    ]
      .filter(Boolean)
      .join(' ');
  };

  const controls = [
    { label: 'Zoom in', action: zoom.zoomIn, icon: 'M8 3v10M3 8h10' },
    { label: 'Zoom out', action: zoom.zoomOut, icon: 'M3 8h10' },
    {
      label: homeArea ? 'Show the whole region' : 'Show the whole map',
      action: zoom.reset,
      icon: 'M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4',
    },
  ];

  /** Where on the map a click landed, in viewBox units; the shape's label point if unknown. */
  const clickPoint = (event: MouseEvent<SVGElement>, id: string): MapPoint => {
    const matrix = layerRef.current?.getScreenCTM?.();
    if (matrix) {
      const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      return [x, y];
    }
    return shapeById.get(id)?.labelPoint ?? [0, 0];
  };

  const clickHandler = (id: string) =>
    clickableIds.has(id) && onCountryClick
      ? (event: MouseEvent<SVGElement>) => onCountryClick(id, clickPoint(event, id))
      : undefined;

  const renderShape = ({ id, d }: MapShape) => {
    const highlight = highlights[id];
    // The answer's country inks its border in: a dash as long as the whole outline.
    const inks = highlight === 'correct' || highlight === 'reveal';
    return (
      <path
        key={id}
        d={d}
        data-id={id}
        className={classesFor(id, 'world-map__shape')}
        pathLength={inks ? 1 : undefined}
        onClick={clickHandler(id)}
      />
    );
  };

  // Hatching over found and missed countries: their own paths, never clicked.
  const hatched = highlighted.flatMap((shape) => {
    const highlight = highlights[shape.id];
    const kind = highlight && HATCHED[highlight];
    return kind ? [{ shape, kind, highlight }] : [];
  });

  return (
    <div className="world-map">
      <svg
        ref={svgRef}
        className={`world-map__svg${onCountryClick ? ' world-map__svg--answering' : ''}`}
        viewBox={`0 0 ${width} ${height}`}
        // An "application": screen readers pass the arrow keys to it (ADR 0005).
        role="application"
        aria-label="World map"
        aria-describedby={descriptionId}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onBlur={() => (answerKeyRef.current = null)}
        data-autofocus={focusTarget || undefined}
      >
        <defs>
          {(['ok', 'wrong'] as const).map((kind) => (
            // Scaled with the zoom in updateOverlays.
            <pattern
              key={kind}
              id={hatchId(kind)}
              className="world-map__hatch"
              patternUnits="userSpaceOnUse"
              width={HATCH_SPACING}
              height={HATCH_SPACING}
              patternTransform="rotate(45)"
            >
              <rect
                className={`world-map__hatch-line world-map__hatch-line--${kind}`}
                width={HATCH_LINE}
                height={HATCH_SPACING}
              />
            </pattern>
          ))}
        </defs>
        {/* d3-zoom sets this group's transform; React never does. */}
        <g ref={layerRef}>
          <path className="world-map__ocean" d={sphere} />
          {plain.map(renderShape)}
          {highlighted.map(renderShape)}
          {hatched.map(({ shape, kind, highlight }) => (
            <path
              key={`hatch-${shape.id}`}
              d={shape.d}
              className={`world-map__hatching world-map__hatching--${highlight}`}
              fill={`url(#${hatchId(kind)})`}
            />
          ))}
          {markers.map(({ id, centroid: [cx, cy] }) => (
            <circle
              key={id}
              cx={cx}
              cy={cy}
              data-id={id}
              className={classesFor(id, 'world-map__shape world-map__marker')}
              onClick={clickHandler(id)}
            />
          ))}
          {cursorShape && (
            // Its own outline on top of everything, so neighbours do not cover it. It
            // keeps a wrong answer's dashes (ADR 0005).
            <path
              d={cursorShape.d}
              data-cursor-for={cursorShape.id}
              className={[
                'world-map__cursor',
                highlights[cursorShape.id] && `world-map__cursor--${highlights[cursorShape.id]}`,
              ]
                .filter(Boolean)
                .join(' ')}
            />
          )}
          {rings.map(({ id, centroid: [cx, cy] }) => (
            <circle
              key={`ring-${id}`}
              cx={cx}
              cy={cy}
              data-ring-for={id}
              className={['world-map__ring', highlights[id] && `world-map__ring--${highlights[id]}`]
                .filter(Boolean)
                .join(' ')}
            />
          ))}
          {cursorShape && (
            <circle
              key={`cursor-${cursorShape.id}`}
              cx={cursorShape.labelPoint[0]}
              cy={cursorShape.labelPoint[1]}
              data-ring-for={cursorShape.id}
              className="world-map__ring world-map__ring--cursor"
            />
          )}
        </g>
        {answer && (
          // Outside the zoomed layer, placed by placeAnswerMark. A new key per answer
          // drops the pin (and draws the line) again.
          <g
            key={answer.point.join(',')}
            className={`world-map__answer world-map__answer--${answer.correct ? 'right' : 'wrong'}`}
            data-x={answer.point[0]}
            data-y={answer.point[1]}
            data-edge-x={answer.miss?.edge?.[0]}
            data-edge-y={answer.miss?.edge?.[1]}
            aria-hidden="true"
          >
            {answer.miss && (
              <>
                {answer.miss.edge && (
                  <g className="world-map__miss">
                    {/* The line draws out from the pin: a mask that grows along it. */}
                    <mask id={missMaskId} maskUnits="userSpaceOnUse" x="-20" y="-20" height="40">
                      <rect className="world-map__miss-reveal" x="-10" y="-10" height="20" />
                    </mask>
                    <g mask={`url(#${missMaskId})`}>
                      <line className="world-map__miss-line" x1="0" y1="0" y2="0" />
                      <circle className="world-map__miss-end" cy="0" r="4" />
                    </g>
                  </g>
                )}
                <text className="world-map__miss-label">{answer.miss.label}</text>
              </>
            )}
            <g className="world-map__pin">
              <ellipse className="world-map__pin-shadow" rx="6" ry="2.2" cy="1" />
              <g className="world-map__pin-drop">
                <circle className="world-map__pin-ring" r={PIN_RADIUS} />
                <circle className="world-map__pin-dot" r="3" />
              </g>
            </g>
          </g>
        )}
      </svg>
      <p id={descriptionId} className="visually-hidden">
        {description ? `${description}. ` : ''}
        {KEYBOARD_HELP}
      </p>
      {/* Names the country under the keyboard cursor. */}
      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>
      <div className="world-map__controls" role="group" aria-label="Map zoom">
        {controls.map(({ label, action, icon }) => (
          <button
            key={label}
            type="button"
            className="world-map__control"
            aria-label={label}
            title={label}
            onClick={action}
          >
            <svg aria-hidden="true" viewBox="0 0 16 16">
              <path d={icon} />
            </svg>
          </button>
        ))}
      </div>
    </div>
  );
}

export default WorldMap;
