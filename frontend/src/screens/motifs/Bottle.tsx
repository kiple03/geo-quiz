import { useEffect, useRef } from 'react';
import { motionEnabled } from '../../settings/motion';
import './motifs.css';

const WIDTH = 460;
const HEIGHT = 120;
/** The sky above the bottle that is left out of view. */
const TOP = 32;
/** Where the bottle floats, and how far it drifts to leave the sea at the right. */
const START = { x: 120, y: 46 };
const DRIFT = WIDTH - START.x + 20;
const DRIFT_MS = 2600;

/** Rows of waves, each a run of curves wider than the sea, so they can roll left. */
const WAVES = Array.from({ length: 5 }, (_, row) => {
  const y = 64 + row * 12;
  let d = `M-40 ${y}`;
  for (let x = -40; x < WIDTH + 40; x += 40) d += `q10 -5 20 0t20 0`;
  return { d, opacity: 1 - row * 0.16 };
});

/** The bottle drifting off: right across the sea, rising and falling with the waves. */
const DRIFT_FRAMES = Array.from({ length: 13 }, (_, i) => {
  const t = i / 12;
  return { transform: `translate(${t * DRIFT}px, ${Math.sin(t * 9) * 6}px)` };
});

/**
 * The message in a bottle on the Forgot password card (ADR 0018, "A motif per page"). It
 * bobs on a hatched sea; once the link is asked for (`sent`) it is corked and drifts off.
 * With animations off it is simply gone. Decoration only: the note says what happened,
 * and, like it, the bottle goes whether or not the account exists.
 */
export function Bottle({ sent }: { sent: boolean }) {
  const drift = useRef<SVGGElement>(null);

  useEffect(() => {
    const element = drift.current;
    if (!sent || !element) return;
    if (motionEnabled() && typeof element.animate === 'function') {
      const animation = element.animate(DRIFT_FRAMES, {
        duration: DRIFT_MS,
        easing: 'ease-in',
        fill: 'forwards',
      });
      return () => animation.cancel();
    }
    element.style.visibility = 'hidden';
  }, [sent]);

  return (
    <svg
      className="bottle-sea"
      viewBox={`0 ${TOP} ${WIDTH} ${HEIGHT - TOP}`}
      aria-hidden="true"
      focusable="false"
    >
      <g className="bottle-waves">
        {WAVES.map(({ d, opacity }) => (
          <path key={d} className="bottle-wave" d={d} opacity={opacity} />
        ))}
      </g>
      <g transform={`translate(${START.x} ${START.y})`}>
        <g ref={drift} className={sent ? 'bottle bottle--sent' : 'bottle'}>
          <g className="bottle-bob">
            <path
              className="bottle-glass"
              d="M0 0h34a10 10 0 0 1 10 10v4a10 10 0 0 1-10 10H0a6 6 0 0 1-6-6v-12a6 6 0 0 1 6-6z"
            />
            {sent && <rect className="bottle-cork" x="44" y="7" width="12" height="10" />}
            <path className="bottle-note" d="M4 7h22v10H4z" />
            <path className="bottle-writing" d="M7 10h16M7 13h12" />
          </g>
        </g>
      </g>
    </svg>
  );
}
