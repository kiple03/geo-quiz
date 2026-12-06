import { useEffect, useRef } from 'react';
import { motionEnabled } from '../../settings/motion';
import './motifs.css';

/** Where the needle rests before anything happened (also in motifs.css). */
const REST = -38;

/** The needle's dance when lost, as turns from where it was; it ends this far round. */
const LOST_TURNS = [0, 150, -70, 60, -25, 200];
const LOST_MS = 1600;

const TICKS = Array.from({ length: 36 }, (_, i) => i * 10);

/**
 * The compass in the corner of the Log in card (ADR 0018, "A motif per page"). Each
 * bump of `lost` (a login turned down) sends the needle spinning, ending somewhere new;
 * with animations off it just points there. Decoration only: the error says it in text.
 */
export function Compass({ lost }: { lost: number }) {
  const needle = useRef<SVGGElement>(null);
  const angle = useRef(REST);

  useEffect(() => {
    if (lost === 0 || !needle.current) return;
    const from = angle.current;
    const to = from + LOST_TURNS[LOST_TURNS.length - 1];
    angle.current = to;
    const element = needle.current;
    element.style.transform = `rotate(${to}deg)`;
    if (motionEnabled() && typeof element.animate === 'function') {
      element.animate(
        LOST_TURNS.map((turn) => ({ transform: `rotate(${from + turn}deg)` })),
        { duration: LOST_MS, easing: 'ease-in-out' },
      );
    }
  }, [lost]);

  return (
    <svg className="compass" viewBox="0 0 150 150" aria-hidden="true" focusable="false">
      <circle className="compass-face" cx="75" cy="75" r="56" />
      <circle className="compass-ring" cx="75" cy="75" r="50" />
      {TICKS.map((a) => (
        <line
          key={a}
          className={a % 90 ? 'compass-tick' : 'compass-tick compass-tick--major'}
          x1="75"
          y1={a % 90 ? 22 : 19}
          x2="75"
          y2="25"
          transform={`rotate(${a} 75 75)`}
        />
      ))}
      <path className="compass-rose" d="M75 30l7 45-7 45-7-45z" />
      <path className="compass-rose" d="M30 75l45-7 45 7-45 7z" />
      <text className="compass-north" x="75" y="16" textAnchor="middle">
        N
      </text>
      {/* Rests at REST (motifs.css) until the first time it is lost. */}
      <g ref={needle} className="compass-needle">
        <path className="compass-needle-north" d="M75 34l6 41h-12z" />
        <path className="compass-needle-south" d="M75 116l6-41h-12z" />
        <circle className="compass-pin" cx="75" cy="75" r="4" />
      </g>
    </svg>
  );
}
