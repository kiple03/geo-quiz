import { OVER_SIZE } from './countryView';
import { EIFFEL, EVEREST, besideHeight, type LocalTime } from './words';

/** The small drawings on a country's page. */
/** The country laid over one of about its size, or one everyone knows (`sizeOver`). */
export function SizeOver({ front, back }: { front: string; back: string }) {
  return (
    <svg viewBox={`0 0 ${OVER_SIZE} ${OVER_SIZE}`} aria-hidden="true">
      <path className="about-size-back" d={back} />
      <path className="about-size-front" d={front} />
    </svg>
  );
}

const GROUND = 205;

/** The highest place in the country, beside something everyone knows. */
export function Peak({ m }: { m: number }) {
  const beside = besideHeight(m);
  const top = (height: number) => GROUND - (height / (beside?.m ?? EVEREST)) * 165;
  const low = beside?.m === EIFFEL;
  return (
    <svg viewBox="0 0 300 215" aria-hidden="true">
      {low && (
        <>
          <path
            className="about-peak-other"
            d="M190 205Q212 160 216 95L219 35L222 95Q226 160 248 205H236Q219 168 202 205ZM206 160H232M213 110H225"
          />
          <path className="about-peak" d={`M20 205Q60 203 90 ${top(m)}Q120 203 165 205Z`} />
        </>
      )}
      {!low && beside && <Mountain x={205} top={top(beside.m)} width={88} other />}
      {!low && <Mountain x={beside ? 92 : 150} top={top(m)} width={beside ? 82 : 100} />}
      <path className="about-peak-ground" d="M5 205H295" />
      {beside && (
        <text x={207} y={24}>
          {beside.name.replace('The ', '')}
        </text>
      )}
    </svg>
  );
}

function Mountain({
  x,
  top,
  width: w,
  other = false,
}: {
  x: number;
  top: number;
  width: number;
  other?: boolean;
}) {
  const h = GROUND - top;
  return (
    <>
      <path
        className={other ? 'about-peak-other' : 'about-peak'}
        d={
          `M${x - w} ${GROUND}L${x - w * 0.45} ${top + h * 0.5}L${x - w * 0.3} ${top + h * 0.42}` +
          `L${x} ${top}L${x + w * 0.22} ${top + h * 0.3}L${x + w * 0.4} ${top + h * 0.38}` +
          `L${x + w} ${GROUND}Z`
        }
      />
      {h > 50 && (
        <path
          className="about-peak-snow"
          d={
            `M${x} ${top}L${x - w * 0.17} ${top + h * 0.24}l${w * 0.1} -4l${w * 0.07} 9` +
            `l${w * 0.09} -10l${w * 0.1} 9Z`
          }
        />
      )}
    </>
  );
}

/** A clock with the time there. */
export function ClockFace({ time: { hours, minutes } }: { time: LocalTime }) {
  const turn = (degrees: number) => `rotate(${degrees} 50 50)`;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <circle className="about-clock" cx={50} cy={50} r={44} />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} className="about-clock-mark" d="M50 11v6" transform={turn(i * 30)} />
      ))}
      <path className="about-clock-hour" d="M50 50V28" transform={turn(hours * 30 + minutes / 2)} />
      <path className="about-clock-minute" d="M50 50V17" transform={turn(minutes * 6)} />
    </svg>
  );
}
