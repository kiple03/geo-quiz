import { useId, useMemo, useRef, type CSSProperties } from 'react';
import type { WorldTopology } from '../../data/types';
import { getMapGeometry, type GeoBox } from '../../map/geometry';
import DegreeFrame from '../../ui/DegreeFrame';
import { useBoxSize } from '../../ui/useBoxSize';
import type { AnswerRecord } from '../engine/types';
import { regionArea, restView, toInset } from '../inset/insetView';

interface RoundMapProps {
  world: WorldTopology;
  /** The round's area in degrees (`regionsFrame`); undefined for the whole world. */
  frame: GeoBox | undefined;
  answers: readonly AnswerRecord[];
  /** The question picked out (pointed at or focused here or in the log), if any. */
  active: number | null;
  onActive: (index: number | null) => void;
}

/**
 * The map of a finished round (ADR 0018, Results), for every game: each asked country
 * green or red-hatched with its question number on its largest part, replayed in order
 * as the screen opens (CSS, about 0.16 s a question; all at once with animations off).
 * Pointing at a country picks out its row in the log, and the other way round. Hidden
 * from screen readers: the log says the same in words.
 */
function RoundMap({ world, frame, answers, active, onActive }: RoundMapProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const size = useBoxSize(boxRef);
  const hatchId = `${useId()}-hatch`;
  const geometry = getMapGeometry(world);
  const area = useMemo(() => regionArea(world, frame), [world, frame]);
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
  const view = ready ? restView(size, area) : null;

  return (
    <div className="round-map" aria-hidden="true">
      <DegreeFrame className="round-map-frame">
        <div ref={boxRef} className="round-map-box">
          {ready && view && (
            <svg
              className="round-map-svg"
              width={size.width}
              height={size.height}
              viewBox={`0 0 ${size.width} ${size.height}`}
              focusable="false"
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
              <g
                className="round-map-land"
                transform={`translate(${view.x} ${view.y}) scale(${view.k})`}
              >
                {geometry.shapes.map((shape) => {
                  const i = asked.get(shape.id);
                  if (i === undefined) return <path key={shape.id} d={shape.d} />;
                  const right = answers[i].correct;
                  return (
                    <path
                      key={shape.id}
                      d={shape.d}
                      className={`round-map-asked round-map-asked--${right ? 'right' : 'wrong'}${active === i ? ' round-map-asked--on' : ''}`}
                      // A style, as the land's CSS fill would beat an attribute.
                      style={
                        { '--i': i, fill: right ? undefined : `url(#${hatchId})` } as CSSProperties
                      }
                      onPointerEnter={() => onActive(i)}
                      onPointerLeave={() => onActive(null)}
                    />
                  );
                })}
              </g>
              {answers.map((record, i) => {
                const shape = shapesById.get(record.question.targetId);
                if (!shape) return null;
                const [x, y] = toInset(view, shape.labelPoint);
                return (
                  <g
                    key={i}
                    className={`round-map-number${active === i ? ' round-map-number--on' : ''}`}
                    transform={`translate(${x}, ${y})`}
                    style={{ '--i': i } as CSSProperties}
                    onPointerEnter={() => onActive(i)}
                    onPointerLeave={() => onActive(null)}
                  >
                    <circle r={9} />
                    <text y={4}>{i + 1}</text>
                  </g>
                );
              })}
            </svg>
          )}
        </div>
      </DegreeFrame>
    </div>
  );
}

export default RoundMap;
