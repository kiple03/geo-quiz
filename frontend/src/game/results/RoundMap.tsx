import {
  memo,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type MouseEvent,
} from 'react';
import type { GameData } from '../../data/load';
import type { WorldTopology } from '../../data/types';
import { shapeCoasts, shapeFills } from '../../map/detail';
import {
  getMapGeometry,
  goesRound,
  MAP_WIDTH,
  type GeoBox,
  type MapShape,
} from '../../map/geometry';
import { landOf } from '../../map/paper/land';
import { usePaper } from '../../map/paper/usePaper';
import { nearestX } from '../../map/wrap';
import '../../map/detail.css';
import DegreeFrame from '../../ui/DegreeFrame';
import { useBoxSize } from '../../ui/useBoxSize';
import MapPanels from '../areas/MapPanels';
import type { AnswerRecord } from '../engine/types';
import { regionArea, restView, toInset, wholeView } from '../inset/insetView';
import { pointsAt } from './pointsAt';

/** The numbers' radius, px. */
const NUMBER_RADIUS = 9;
/** A tap this close to a number (px) is on it: the numbers are smaller than a finger. */
const NUMBER_REACH = 22;

interface RoundMapProps {
  world: WorldTopology;
  /** The round's area in degrees (`regionsFrame`); undefined for the whole world. */
  frame: GeoBox | undefined;
  answers: readonly AnswerRecord[];
  /** The question picked out (pointed at, focused or selected, here or in the log), if any. */
  active: number | null;
  onActive: (index: number | null) => void;
  /** A click or tap: on a question's number or country, or (null) on none. */
  onSelect: (index: number | null) => void;
}

/**
 * The map of a finished round (ADR 0018, Results), for every game: each asked country
 * green or red-hatched with its question number on its largest part, replayed in order
 * as the screen opens (CSS, about 0.16 s a question; all at once with animations off).
 * Pointing at a country picks out its row in the log, and the other way round; a click
 * selects it, so it stays picked out (there is no pointing on a touch screen). Hidden
 * from screen readers: the log says the same in words.
 */
function RoundMap({ data, ...props }: RoundMapProps & { data: GameData }) {
  return (
    <div className="round-map" aria-hidden="true">
      <DegreeFrame className="round-map-frame">
        <MapPanels data={data} world={props.world}>
          {(world) => <OneMap {...props} world={world} />}
        </MapPanels>
      </DegreeFrame>
    </div>
  );
}

/** One map of the round, with the questions about places on it. */
function OneMap({ world, frame, answers, active, onActive, onSelect }: RoundMapProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const size = useBoxSize(boxRef);
  const hatchId = `${useId()}-hatch`;
  const geometry = getMapGeometry(world);
  const round = goesRound(geometry);
  const area = useMemo(() => (round ? regionArea(frame) : geometry.home), [round, frame, geometry]);
  const shapesById = useMemo(
    () => new Map(geometry.shapes.map((shape) => [shape.id, shape])),
    [geometry],
  );
  // Each asked country's question index.
  const asked = useMemo(
    () => new Map(answers.map((record, i) => [record.question.targetId, i])),
    [answers],
  );

  const ready = size !== null && size.width > 0 && size.height > 0;
  const view = useMemo(() => {
    if (!ready || !size) return null;
    return round ? restView(size, area) : wholeView(size, area);
  }, [ready, size, round, area]);
  // The printed-paper look (ADR 0048).
  const land = useMemo(() => landOf(geometry.shapes), [geometry]);
  const { underRef, overRef, paper } = usePaper(geometry, land);
  useLayoutEffect(() => {
    if (view && size) paper.move(view, size);
  }, [view, size, paper]);
  const transform = view ? `translate(${view.x} ${view.y}) scale(${view.k})` : '';
  // The copies of the map in view, side by side (ADR 0043): two for Oceania, across the cut.
  const copies = useMemo(() => {
    if (!view || !size) return [];
    if (!round) return [0];
    const copyAt = (px: number) => (px - view.x) / view.k / MAP_WIDTH;
    const first = Math.floor(copyAt(0) + 1e-6);
    const last = Math.ceil(copyAt(size.width) - 1e-6);
    return Array.from({ length: last - first }, (_, i) => first + i);
  }, [view, size, round]);
  const activeId = active === null ? undefined : answers[active]?.question.targetId;
  const activeShape = activeId === undefined ? undefined : shapesById.get(activeId);

  const numberAt = (i: number) => {
    const shape = shapesById.get(answers[i].question.targetId);
    if (!view || !size || !shape) return null;
    const [x, y] = shape.labelPoint;
    const at = toInset(view, [nearestX(x, (size.width / 2 - view.x) / view.k, geometry.around), y]);
    // Whole also at the map's edge (Kiribati's largest island, on Oceania's).
    const within = (px: number, length: number) =>
      Math.max(NUMBER_RADIUS + 3, Math.min(length - NUMBER_RADIUS - 3, px));
    return [within(at[0], size.width), within(at[1], size.height)];
  };
  // Numbers crowd together on a world map, so a click goes to the nearest one, not to the
  // one drawn on top; a country counts where no number is under the pointer.
  const select = (event: MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const [x, y] = [event.clientX - box.left, event.clientY - box.top];
    let nearest: number | null = null;
    let distance = Infinity;
    answers.forEach((_, i) => {
      const at = numberAt(i);
      const d = at ? Math.hypot(at[0] - x, at[1] - y) : Infinity;
      if (d < distance) [nearest, distance] = [i, d];
    });
    const country = event.target instanceof SVGElement ? event.target.dataset.question : undefined;
    if (distance > NUMBER_RADIUS && country !== undefined) onSelect(Number(country));
    else onSelect(distance <= NUMBER_REACH ? nearest : null);
  };
  const activeAt = active === null ? null : numberAt(active);

  return (
    <div ref={boxRef} className="round-map-box">
      <div ref={underRef} className="paper-map" aria-hidden="true" />
      {ready && view && (
        <svg
          className="round-map-svg"
          width={size.width}
          height={size.height}
          viewBox={`0 0 ${size.width} ${size.height}`}
          focusable="false"
          onClick={select}
        >
          <defs>
            <pattern
              id={hatchId}
              patternUnits="userSpaceOnUse"
              width="5"
              height="5"
              patternTransform={`rotate(45) scale(${1 / view.k})`}
            >
              <rect className="round-map-hatch-ground" width="5" height="5" />
              <rect className="round-map-hatch-line" width="1.4" height="5" />
            </pattern>
          </defs>
          <rect className="round-map-water" width={size.width} height={size.height} />
          <RoundLand
            shapes={geometry.shapes}
            asked={asked}
            answers={answers}
            hatchId={hatchId}
            transform={transform}
            copies={copies}
            onActive={onActive}
          />
          {activeShape && (
            // The picked-out outline on top, so pointing at a row redraws one path,
            // not the whole map.
            <g className="round-map-land round-map-active" transform={transform}>
              {copies.map((copy) => (
                <path
                  key={copy}
                  transform={`translate(${copy * MAP_WIDTH})`}
                  d={activeShape.coast ?? activeShape.d}
                />
              ))}
            </g>
          )}
          {answers.map((_, i) => {
            const at = numberAt(i);
            if (!at) return null;
            return (
              <g
                key={i}
                className="round-map-number"
                transform={`translate(${at[0]}, ${at[1]})`}
                style={{ '--i': i } as CSSProperties}
                onPointerEnter={(e) => pointsAt(e) && onActive(i)}
                onPointerLeave={() => onActive(null)}
              >
                <circle r={NUMBER_RADIUS} />
                <text y={4}>{i + 1}</text>
              </g>
            );
          })}
          {active !== null && activeAt && (
            // Again on top: other numbers may cover it.
            <g
              className="round-map-number round-map-number--on"
              transform={`translate(${activeAt[0]}, ${activeAt[1]})`}
            >
              <circle r={NUMBER_RADIUS + 2} />
              <text y={4}>{active + 1}</text>
            </g>
          )}
        </svg>
      )}
      <div ref={overRef} className="paper-map" aria-hidden="true" />
    </div>
  );
}

interface RoundLandProps {
  shapes: readonly MapShape[];
  asked: ReadonlyMap<string, number>;
  answers: readonly AnswerRecord[];
  hatchId: string;
  transform: string;
  /** Which copies of the map to draw: 0 is the one in the shapes' own coordinates. */
  copies: readonly number[];
  onActive: (index: number | null) => void;
}

/** Every shape, the asked ones coloured; memoized, so picking out a question skips it. */
const RoundLand = memo(function RoundLand({
  shapes,
  asked,
  answers,
  hatchId,
  transform,
  copies,
  onActive,
}: RoundLandProps) {
  const land = shapes.flatMap((shape) => {
    const i = asked.get(shape.id);
    const right = i !== undefined && answers[i].correct;
    const marked =
      i === undefined ? '' : `round-map-asked round-map-asked--${right ? 'right' : 'wrong'}`;
    return [
      ...shapeFills(shape, undefined, '').map(({ d, piece }) => (
        <path
          key={shape.id}
          d={d}
          data-question={i}
          className={`${marked}${piece ? ' map-detail-piece' : ''}`.trim() || undefined}
          // A style, as the land's CSS fill would beat an attribute.
          style={
            i === undefined
              ? undefined
              : ({ '--i': i, fill: right ? undefined : `url(#${hatchId})` } as CSSProperties)
          }
          onPointerEnter={i === undefined ? undefined : (e) => pointsAt(e) && onActive(i)}
          onPointerLeave={i === undefined ? undefined : () => onActive(null)}
        />
      )),
      ...shapeCoasts(shape, undefined, '').map(({ d }) => (
        <path
          key={`${shape.id}-coast`}
          d={d}
          className={`${marked} map-detail-coast`.trim()}
          style={i === undefined ? undefined : ({ '--i': i } as CSSProperties)}
        />
      )),
    ];
  });
  return (
    <g className="round-map-land" transform={transform}>
      {copies.map((copy) => (
        <g key={copy} transform={copy ? `translate(${copy * MAP_WIDTH})` : undefined}>
          {land}
        </g>
      ))}
    </g>
  );
});

export default RoundMap;
