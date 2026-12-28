import { useId, useRef } from 'react';
import { useBoxSize } from '../../ui/useBoxSize';
import { bandHeight, formatCount, formatDay, type Curve } from './periods';

/** Room for the numbers at the left, the days below and the highest day's number above. */
const LEFT = 34;
const RIGHT = 8;
const BOTTOM = 28;
const TOP = 30;
/** Where the box can't be measured (jsdom). */
const SOME_WIDTH = 360;
/** The least room for a day's name (the first begins at its point, the next is centred), and how many points apart they may be. */
const DAY_ROOM = 61;
const DAY_STEPS = [1, 2, 4, 7] as const;
const MANY_DAYS_STEPS = [7, 14] as const;
const WEEK_STEPS = [4, 8, 13, 26] as const;

/**
 * A curve as a height profile: the land under it coloured by its height, as on a map, and the
 * highest point marked with its number.
 */
function HeightProfile({ curve, label }: { curve: Curve; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const width = useBoxSize(box)?.width || SOME_WIDTH;
  return (
    <div ref={box} className="statistics-profile">
      {curve.points.length === 0 ? (
        <p className="note">Nothing counted yet</p>
      ) : (
        <Profile curve={curve} label={label} width={width} />
      )}
    </div>
  );
}

function Profile({ curve, label, width }: { curve: Curve; label: string; width: number }) {
  const id = useId();
  const { points, weekly } = curve;
  const height = width < 600 ? 230 : 300;
  const ground = height - BOTTOM;
  const plot = width - LEFT - RIGHT;
  const peak = points.reduce((best, { count }, i) => (count > points[best].count ? i : best), 0);
  const highest = points[peak].count;
  const band = bandHeight(highest);
  const bands = Math.max(1, Math.ceil(highest / band));

  // One point alone is a plain, all the way across.
  const gap = points.length > 1 ? plot / (points.length - 1) : 0;
  const x = (i: number) => LEFT + i * gap;
  const y = (count: number) => ground - (count / Math.max(highest, band)) * (ground - TOP);
  const line =
    `M${points.map(({ count }, i) => `${x(i).toFixed(1)} ${y(count).toFixed(1)}`).join('L')}` +
    (points.length > 1 ? '' : `H${LEFT + plot}`);

  const steps = weekly ? WEEK_STEPS : points.length > 14 ? MANY_DAYS_STEPS : DAY_STEPS;
  const step = steps.find((n) => n * gap >= DAY_ROOM) ?? steps[steps.length - 1];

  const unit = weekly ? ' in a week' : '';
  const first = formatDay(points[0].day);
  const most =
    highest > 0 ? `, the most ${formatCount(highest)}${unit}, ${formatDay(points[peak].day)}` : '';
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      height={height}
      role="img"
      aria-label={`${label} from ${first}${most}`}
    >
      {Array.from({ length: bands }, (_, i) => (
        <g key={i}>
          <clipPath id={`${id}-${i}`}>
            <rect x="0" width={width} y={y((i + 1) * band)} height={y(0) - y(band)} />
          </clipPath>
          <path
            className={`statistics-land statistics-land--${i + 1}`}
            clipPath={`url(#${id}-${i})`}
            d={`${line}V${ground}H${LEFT}Z`}
          />
        </g>
      ))}
      {Array.from({ length: Math.floor(Math.max(highest, band) / band) + 1 }, (_, i) => (
        <g key={i}>
          <path
            className={i === 0 ? 'statistics-ground' : 'statistics-height'}
            d={`M${LEFT} ${y(i * band)}h${plot}`}
          />
          <text x={LEFT - 7} y={y(i * band) + 4} textAnchor="end">
            {formatCount(i * band)}
          </text>
        </g>
      ))}
      <path className="statistics-curve" d={line} />
      {points.map(({ day }, i) =>
        i % step === 0 ? (
          <text key={day} x={x(i)} y={height - 8} textAnchor={i === 0 ? 'start' : 'middle'}>
            {formatDay(day)}
          </text>
        ) : null,
      )}
      {highest > 0 && (
        <g transform={`translate(${x(peak)} ${y(highest)})`}>
          <path className="statistics-peak" d="M-5 -5h10l-5 -9z" />
          {/* Beside its mark, on the side with room. */}
          <text
            className="statistics-peak-count"
            x={x(peak) > width - 110 ? -10 : 10}
            y="-6"
            textAnchor={x(peak) > width - 110 ? 'end' : 'start'}
          >
            {formatCount(highest)}
            {unit}
          </text>
        </g>
      )}
    </svg>
  );
}

export default HeightProfile;
