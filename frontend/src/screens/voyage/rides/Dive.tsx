import type { CSSProperties } from 'react';
import type { Craft, JourneyPicture } from '../../../data/voyage';
import { CraftBody } from './Crew';
import './Dive.css';
import { BUBBLES, WAVE } from './film';

/** So many that it is long enough for the widest, lowest view: 4400 px, and it moves on 528. */
const ROUNDS = 9;
/** Low enough for the line to cover where the two paintings meet. */
const HEIGHT = 8;

const wave = (lower: number) =>
  Array.from({ length: (ROUNDS * WAVE) / 20 + 1 }, (_, i) => {
    const turn = (i / (WAVE / 20)) * 2 * Math.PI;
    const y = lower + Math.sin(turn) * HEIGHT + (lower ? Math.sin(turn * 5) * 3 : 0);
    return `${i === 0 ? 'M' : 'L'}${i * 20} ${y.toFixed(1)}`;
  }).join('');
const [LINE, UNDER, DEEPER] = [0, 17, 33].map(wave);

/**
 * The water the submarine goes down into (`divePlan.ts`): a view of its own that comes up over the
 * painting from below, with the reef and the submarine again. `filmDive` moves it. It lies over the
 * strip, not in it: Safari paints too late what is carried along against the strip's movement.
 */
function Dive({ craft, reef }: { craft: Craft; reef: JourneyPicture }) {
  return (
    <span className="journey-below" data-part="below">
      <span className="journey-water" data-dive="water">
        <span className="journey-water-still" data-dive="still">
          <img
            className="journey-reef"
            src={reef.url}
            alt=""
            draggable={false}
            data-dive="reef"
            style={{ '--width': reef.width } as CSSProperties}
          />
          <span
            className="journey-craft journey-craft--submarine"
            data-dive="submarine"
            style={{ '--at': 0, '--low': 0 } as CSSProperties}
          >
            <CraftBody craft={craft} moves />
            <span data-dive="bubbles" className="journey-craft-body">
              {Array.from({ length: BUBBLES }, (_, i) => (
                <span
                  key={i}
                  className="journey-bubble"
                  data-bubble={i}
                  style={{ '--size': 5 + (i % 4) * 3.4 } as CSSProperties}
                />
              ))}
            </span>
          </span>
        </span>
      </span>
      <svg
        className="journey-waterline"
        viewBox={`0 -45 ${ROUNDS * WAVE} 90`}
        style={{ '--width': ROUNDS * WAVE } as CSSProperties}
        data-dive="line"
      >
        <path d={DEEPER} stroke="#e2f8f4" strokeWidth="2" opacity="0.45" />
        <path d={UNDER} stroke="#e2f8f4" strokeWidth="3" opacity="0.8" />
        <path d={LINE} stroke="#1c4a62" strokeWidth="18" />
        <path d={LINE} stroke="#fbfff9" strokeWidth="14" />
      </svg>
    </span>
  );
}

export default Dive;
