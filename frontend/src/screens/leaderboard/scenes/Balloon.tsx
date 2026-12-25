import { useId } from 'react';
import Engraved from './Engraved';
import { BASE, PLACE_SIZE, PLACE_X, f, type Place } from './layout';

const RADII = [34, 29, 25] as const;

/** Fill the map: a hot-air balloon. */
export default function Balloon({ place }: { place: Place }) {
  const clip = useId();
  const r = RADII[place];
  const x = PLACE_X[place];
  const top = BASE - 140 * PLACE_SIZE[place] + 4;
  const cy = top + r;
  const neck = cy + r * 1.32;
  const basket = neck + r * 0.42;
  const envelope =
    `M${f(x - r * 0.2)} ${f(neck)}C${f(x - r * 0.5)} ${f(cy + r * 0.85)} ${f(x - r)} ${f(cy + r * 0.55)} ${f(x - r)} ${f(cy)}` +
    `A${r} ${r} 0 0 1 ${f(x + r)} ${f(cy)}` +
    `C${f(x + r)} ${f(cy + r * 0.55)} ${f(x + r * 0.5)} ${f(cy + r * 0.85)} ${f(x + r * 0.2)} ${f(neck)}z`;
  /** A light strip from the top to the neck, between two parts of the width. */
  const strip = (a: number, b: number) =>
    `M${x} ${f(top)}C${f(x + a * r * 1.3)} ${f(top + r * 0.15)} ${f(x + a * r * 1.3)} ${f(cy + r * 0.7)} ${f(x + a * r * 0.2)} ${f(neck)}` +
    `L${f(x + b * r * 0.2)} ${f(neck)}C${f(x + b * r * 1.3)} ${f(cy + r * 0.7)} ${f(x + b * r * 1.3)} ${f(top + r * 0.15)} ${x} ${f(top)}z`;
  const ropes = [-0.2, -0.07, 0.07, 0.2].map(
    (part) => `M${f(x + part * r)} ${f(neck)}L${f(x + part * r * 0.95)} ${f(basket)}`,
  );
  return (
    <g>
      <path className="scene-line scene-thin" d={ropes.join('')} />
      <Engraved d={envelope} x={x - r} y={top} width={r * 2} height={r * 2.4} from={0.7} />
      <clipPath id={clip}>
        <path d={envelope} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <path
          className="scene-pale scene-strip"
          d={strip(-0.72, -0.4) + strip(-0.13, 0.13) + strip(0.4, 0.72)}
        />
        <path
          className="scene-rich scene-line"
          d={
            `M${f(x - r - 2)} ${f(cy + r * 0.05)}q${r} ${f(r * 0.34)} ${r * 2 + 4} 0` +
            `v${f(r * 0.2)}q${-r} ${f(r * 0.34)} ${-r * 2 - 4} 0z`
          }
        />
      </g>
      <path className="scene-outline" d={envelope} />
      <Engraved
        d={`M${f(x - r * 0.22)} ${f(basket)}h${f(r * 0.44)}l${f(-r * 0.05)} ${f(r * 0.3)}h${f(-r * 0.34)}z`}
        x={x - r * 0.22}
        y={basket}
        width={r * 0.44}
        height={r * 0.3}
        gap={2}
        from={0.1}
      />
    </g>
  );
}
