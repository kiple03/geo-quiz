import Engraved from './Engraved';
import { BASE as B, PLACE_SIZE, PLACE_X, f, type Place } from './layout';

/** Its arms: which side, how far down and how long, in the 1st's size. */
const ARMS = [
  { side: 1, top: 16, length: 50 },
  { side: -1, top: 43, length: 46 },
  { side: 1, top: 70, length: 38 },
] as const;

/** "States and counties": a signpost at a crossroads (ADR 0069). */
export default function Signpost({ place }: { place: Place }) {
  const x = PLACE_X[place];
  const s = PLACE_SIZE[place];
  const y = B - 132 * s;
  const r = 4.5 * s;
  return (
    <g>
      <Engraved
        d={`M${f(x - 13 * s)} ${B}l${f(4 * s)} ${f(-9 * s)}h${f(18 * s)}l${f(4 * s)} ${f(9 * s)}z`}
        x={x - 13 * s}
        y={B - 9 * s}
        width={26 * s}
        height={9 * s}
      />
      <Engraved
        d={`M${f(x - r)} ${f(B - 9 * s)}V${f(y + 9 * s)}h${f(2 * r)}V${f(B - 9 * s)}z`}
        x={x - r}
        y={y}
        width={2 * r}
        height={B - y}
        from={0.5}
      />
      <circle className="scene-rich scene-line" cx={x} cy={f(y + 5 * s)} r={f(5.5 * s)} />
      {ARMS.map(({ side, top, length }) => {
        const start = x - 11 * s * side;
        const tip = x + length * s * side;
        const neck = f(tip - 11 * s * side);
        const from = y + top * s;
        const height = 21 * s;
        return (
          <Engraved
            key={top}
            d={`M${f(start)} ${f(from)}H${neck}L${f(tip)} ${f(from + height / 2)}L${neck} ${f(from + height)}H${f(start)}z`}
            x={Math.min(start, tip)}
            y={from}
            width={Math.abs(tip - start)}
            height={height}
            from={0.74}
          />
        );
      })}
    </g>
  );
}
