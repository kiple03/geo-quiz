import { useId } from 'react';
import './motifs.css';

const WIDTH = 640;
const HEIGHT = 280;

/** The wreck, where the course runs out. */
const WX = 432;
const WY = 162;

/** Depths, as a chart prints them in the sea: x, y, fathoms. */
const SOUNDINGS: [number, number, string][] = [
  [80, 170, '4'],
  [150, 180, '6'],
  [230, 150, '7'],
  [290, 110, '9'],
  [360, 60, '12'],
  [262, 192, '11'],
  [320, 248, '14'],
  [490, 105, '17'],
  [600, 175, '21'],
  [560, 210, '24'],
  [530, 70, '19'],
  [600, 125, '22'],
  [390, 262, '18'],
  [110, 232, '8'],
];

const COURSE = 'M40 262C120 250 200 238 270 212C330 190 370 176 404 168';

/**
 * Run aground, the error page's motif (ADR 0032; ADR 0018, "A motif per page"): a piece
 * of sea chart with soundings and depth contours, the course (dashed) running into the
 * chart symbol for a dangerous wreck, ringed by a dotted danger line. When it first
 * shows, the course draws in, then the ring dots in round the wreck (the animation
 * setting shows it at once). Fixed artwork, the same on every crash. Decoration only:
 * the page's text says what happened.
 */
export function Wreck() {
  const id = useId().replace(/[^\w-]/g, '');
  const course = `wreck-course${id}`;
  const ring = `wreck-ring${id}`;
  return (
    <svg className="wreck" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true" focusable="false">
      <defs>
        {/* Solid strokes that draw in, revealing the dashed course and the dotted ring. */}
        <mask id={course}>
          <path className="wreck-reveal wreck-reveal--course" d={COURSE} pathLength={1} />
        </mask>
        <mask id={ring}>
          <circle
            className="wreck-reveal wreck-reveal--ring"
            cx={WX}
            cy={WY}
            r={30}
            pathLength={1}
            transform={`rotate(-90 ${WX} ${WY})`}
          />
        </mask>
      </defs>
      <rect className="wreck-sea" width={WIDTH} height={HEIGHT} />
      <path
        className="wreck-depth"
        d="M0 186C60 170 100 150 160 132C230 110 262 70 300 30C318 12 326 4 330 0"
      />
      <path
        className="wreck-depth wreck-depth--deep"
        d="M0 240C90 226 160 206 230 180C300 154 360 110 410 60C440 30 450 12 456 0"
      />
      <path
        className="wreck-depth"
        d="M150 280C240 262 330 240 420 196C500 156 560 90 600 30C612 14 618 6 620 0"
      />
      <path
        className="wreck-land"
        d="M0 0H250C238 22 214 30 196 52C178 74 150 70 128 92C104 116 70 104 44 128C26 146 12 150 0 152Z"
      />
      {SOUNDINGS.map(([x, y, depth]) => (
        <text key={`${x},${y}`} className="wreck-sounding" x={x} y={y}>
          {depth}
        </text>
      ))}
      <text className="wreck-lettering" x={612} y={250} textAnchor="end">
        Foul ground
      </text>
      <path className="wreck-course" d={COURSE} mask={`url(#${course})`} />
      <circle className="wreck-danger" cx={WX} cy={WY} r={30} mask={`url(#${ring})`} />
      <g className="wreck-mark">
        <path
          className="wreck-symbol"
          d={`M${WX - 20} ${WY}H${WX + 20}M${WX} ${WY - 10}V${WY + 10}M${WX - 10} ${WY - 7}V${WY + 7}M${WX + 10} ${WY - 7}V${WY + 7}`}
        />
        <text className="wreck-label" x={WX + 37} y={WY + 5}>
          Wk
        </text>
      </g>
    </svg>
  );
}
