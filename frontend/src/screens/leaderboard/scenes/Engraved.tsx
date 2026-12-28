import { useId } from 'react';
import { f } from './layout';

interface EngravedProps {
  /** The shape, as path data. */
  d: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Where the shade starts, as a part of the width. */
  from?: number;
  /** Between the shade's lines. */
  gap?: number;
  /** In the game's light colour instead. */
  pale?: boolean;
}

/** A shape in the game's darker colour, its right side shaded with lines like an engraving. */
export default function Engraved({
  d,
  x,
  y,
  width,
  height,
  from = 0.6,
  gap = 2.6,
  pale = false,
}: EngravedProps) {
  const id = useId();
  const left = x + width * from;
  const lines = Array.from(
    { length: Math.ceil(height / gap) },
    (_, i) => `M${f(left)} ${f(y + i * gap + 1)}h${f(width)}`,
  );
  return (
    <g>
      <clipPath id={id}>
        <path d={d} />
      </clipPath>
      <path className={pale ? 'scene-pale' : 'scene-rich'} d={d} />
      <g clipPath={`url(#${id})`}>
        <rect
          className={pale ? 'scene-shade scene-shade--light' : 'scene-shade'}
          x={left}
          y={y}
          width={width}
          height={height}
        />
        <path className="scene-stroke" d={lines.join('')} />
      </g>
      <path className="scene-line" d={d} />
    </g>
  );
}
