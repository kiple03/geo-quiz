import Engraved from './Engraved';
import { BASE as B, PLACE_SIZE, PLACE_X, f, type Place } from './layout';

/** 1st: a column with a statue on top. */
function Column({ x, y }: { x: number; y: number }) {
  const turns = Array.from(
    { length: 9 },
    (_, i) => `M${x - 9.5} ${f(B - 38 - i * 7.2)}q9.5 3 19-4`,
  );
  return (
    <>
      <Engraved
        d={`M${x - 26} ${B}v-9h52v9zM${x - 20} ${B - 9}v-25h40v25z`}
        x={x - 26}
        y={B - 34}
        width={52}
        height={34}
      />
      <Engraved
        d={`M${x - 10} ${B - 34}L${x - 8} ${f(y + 31)}h16L${x + 10} ${B - 34}z`}
        x={x - 10}
        y={y + 31}
        width={20}
        height={B - 65 - y}
        from={0.65}
      />
      <path className="scene-line scene-thin" d={turns.join('')} />
      <Engraved
        d={`M${x - 13} ${f(y + 31)}v-5h26v5z`}
        x={x - 13}
        y={y + 26}
        width={26}
        height={5}
      />
      <path
        className="scene-rich scene-line"
        d={`M${x - 5} ${f(y + 26)}l1.5-14q-1-5 3.5-5t3.5 5l1.5 14z`}
      />
      <circle className="scene-rich scene-line" cx={x} cy={y + 4} r="3.5" />
      <path className="scene-line" d={`M${x + 3} ${f(y + 12)}l8-5M${x + 11} ${f(y + 1)}v25`} />
    </>
  );
}

/** 2nd: an obelisk. */
function Obelisk({ x, y }: { x: number; y: number }) {
  const signs = [0, 1, 2, 3, 4].map((i) => `M${x - 5} ${f(y + 22 + i * 11)}h4m-4 3h3m-3 3h4`);
  return (
    <>
      <Engraved
        d={`M${x - 24} ${B}v-7h48v7zM${x - 17} ${B - 7}v-15h34v15z`}
        x={x - 24}
        y={B - 22}
        width={48}
        height={22}
      />
      <Engraved
        d={`M${x - 11} ${B - 22}L${x - 7} ${f(y + 11)}L${x} ${f(y)}L${x + 7} ${f(y + 11)}L${x + 11} ${B - 22}z`}
        x={x - 11}
        y={y}
        width={22}
        height={B - y}
        from={0.55}
      />
      <path className="scene-line scene-thin" d={`M${x - 7} ${f(y + 11)}h14`} />
      <path className="scene-line" d={signs.join('')} />
    </>
  );
}

/** 3rd: an arch. */
function Arch({ x, y }: { x: number; y: number }) {
  const walls =
    `M${x - 46} ${B}V${f(y + 16)}H${x + 46}V${B}H${x + 34}V${f(y + 58)}a8.5 8.5 0 0 0-17 0V${B}` +
    `h-4V${f(y + 48)}a13 13 0 0 0-26 0V${B}h-4V${f(y + 58)}a8.5 8.5 0 0 0-17 0V${B}z`;
  return (
    <>
      <path className="scene-deep" d={`M${x - 45} ${B}V${f(y + 20)}h90V${B}z`} />
      <Engraved d={walls} x={x - 46} y={y + 16} width={92} height={B - y - 16} from={0.74} />
      <Engraved
        d={`M${x - 50} ${f(y + 18)}h100v-5h-100zM${x - 43} ${f(y + 13)}V${f(y)}h86v13z`}
        x={x - 50}
        y={y}
        width={100}
        height={18}
        from={0.72}
      />
      <path
        className="scene-line scene-thin"
        d={`M${x - 36} ${f(y + 4)}h72M${x - 30} ${f(y + 8)}h60`}
      />
    </>
  );
}

const KINDS = [Column, Obelisk, Arch] as const;

/** Capitals: a monument, another for each place. */
export default function Monument({ place }: { place: Place }) {
  const Kind = KINDS[place];
  return (
    <g>
      <Kind x={PLACE_X[place]} y={B - 136 * PLACE_SIZE[place]} />
    </g>
  );
}
