import './SeaChart.css';

/** Far enough to cross any page. */
const REACH = 6000;
const WINDS = 32;

const at = (angle: number, distance: number) =>
  `${(distance * Math.sin(angle)).toFixed(1)} ${(-distance * Math.cos(angle)).toFixed(1)}`;
const around = <T,>(count: number, make: (angle: number) => T) =>
  Array.from({ length: count }, (_, i) => make((i * 2 * Math.PI) / count));

/** The rhumb lines: a course to every wind. */
const COURSES = around(WINDS, (angle) => `M0 0L${at(angle, REACH)}`).join('');

const TICKS = around(72, (angle) => `M${at(angle, 74)}L${at(angle, 79)}`).join('');

/** A star of `count` points, each half dark and half light: `side` 1 or -1. */
const star = (count: number, turned: number, length: number, waist: number, side: 1 | -1) =>
  around(count, (angle) => {
    const point = angle + turned;
    return `M0 0L${at(point, length)}L${at(point + (side * Math.PI) / count, waist)}Z`;
  }).join('');

/** From the back to the front: the half winds, the diagonals, the four main ones. */
const STARS = [
  [8, Math.PI / 8, 62, 20],
  [4, Math.PI / 4, 78, 20],
  [4, 0, 100, 21],
] as const;

/** A compass rose, 100 from its middle to north. */
function Rose() {
  return (
    <g className="sea-chart-rose">
      <circle r="80" />
      <circle r="74" />
      <path d={TICKS} />
      {STARS.map(([count, turned, length, waist]) => (
        <g key={length}>
          <path className="sea-chart-dark" d={star(count, turned, length, waist, 1)} />
          <path className="sea-chart-light" d={star(count, turned, length, waist, -1)} />
        </g>
      ))}
      <circle className="sea-chart-light" r="11" />
      <path className="sea-chart-dark" d="M0-124c10 8 8 14 0 20c-8-6-10-12 0-20" />
    </g>
  );
}

/**
 * A sea chart's compass roses and rhumb lines behind the leaderboards (ADR 0063), instead of
 * the contour paper. Placed by CSS, from the top of the page, so nothing moves as a board
 * loads or grows. `titled` has a rose at the title too; without it only its lines. Decoration:
 * hidden from screen readers.
 */
function SeaChart({ titled }: { titled: boolean }) {
  return (
    <div className={`sea-chart${titled ? ' sea-chart--titled' : ''}`} aria-hidden="true">
      {[1, 2, 3].map((n) => (
        <svg key={n} className={`sea-chart-centre sea-chart-centre--${n}`} focusable="false">
          <path className="sea-chart-courses" d={COURSES} />
          {(n > 1 || titled) && <Rose />}
        </svg>
      ))}
    </div>
  );
}

export default SeaChart;
