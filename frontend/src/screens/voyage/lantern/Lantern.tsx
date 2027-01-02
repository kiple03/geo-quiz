import './Lantern.css';
import lanternUrl from './lantern.webp';
import { GLASS, type LanternMood } from './mood';

/**
 * The ship's lantern that burns for the days in a row (ADR 0088). Its height is `--lantern-height`.
 * What moves is an element of its own, moved by transform and opacity only: nothing is drawn anew.
 */
function Lantern({ mood }: { mood: LanternMood }) {
  return (
    <span className={`lantern lantern--${mood}`} aria-hidden="true">
      {mood === 'lit' && <span className="lantern-halo" />}
      <img className="lantern-edge" src={lanternUrl} alt="" />
      <img src={GLASS[mood]} alt="" />
      {(mood === 'lit' || mood === 'low') && (
        <svg className="lantern-flame" viewBox="-16 -42 34 52" focusable="false">
          <path
            fill="#cf5327"
            d="M-.5-39c3 9 9 13 12.5 21.5C15.5-7 12 2.5 5 5-2 7.5-11 5-13.5-4-16-13-8.5-18-6.5-27c3 2 4.5 3 5 4C0-28-1-33-.5-39z"
          />
          <path
            className="lantern-ink"
            d="M-.5-40c2 9 9.5 13 13 22 3.5 10 0 21-7.5 23.5C-3 8-12 4-14-4.5c-2-9 5.5-14 7.5-22.5 2 1.5 3.5 3 4.5 4.5M9-20c3 5 4 11 1.5 17"
          />
          <path
            fill="#fbe7a0"
            d="M-.5-16c2 5 6.5 8 6 13.5C5 2 2 4-.5 4-4 4-7 1-6.5-3.5-6-8-2-10.5-.5-16z"
          />
        </svg>
      )}
      <img src={lanternUrl} alt="" />
      {mood === 'smoking' && (
        <svg className="lantern-smoke" viewBox="0 0 24 84" focusable="false">
          <path d="M12 81C1 71 23 65 12 53s9-15 0-27 10-15 3-24" />
        </svg>
      )}
    </span>
  );
}

export default Lantern;
