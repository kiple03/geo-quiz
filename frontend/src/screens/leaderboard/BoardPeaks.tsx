import type { CSSProperties } from 'react';
import type { LeaderboardEntry } from '../../data/leaderboards';
import { IslandMark } from '../../ui/Island';
import { formatClock } from '../format';
import './BoardPeaks.css';

/** How high the peaks stand, by place (1st, 2nd, 3rd): tied players stand as high. */
const HEIGHTS = [1, 0.76, 0.56];

/** Tints by place; the player's own peak is ochre, the colour of their things. */
const TINTS = ['var(--tint-sage)', 'var(--tint-lilac)', 'var(--tint-rose)'];

/** Where each of the top three stands: second, first, third, as on a podium. */
function podium(count: number): number[] {
  if (count >= 3) return [1, 0, 2];
  if (count === 2) return [1, 0];
  return [0];
}

/** The order they rise in: the winner first. */
const RISE_ORDER = [0, 1, 2];

/**
 * A board's top three as three hills above its table (issue #53): the highest for first
 * place, each with the player's island (ADR 0055), its spot height (the player and the
 * time) and the rank at its foot.
 * They rise when the board opens or changes (the screen gives each board its own key),
 * only with animations on. A picture of the table's first rows, so it is hidden from
 * screen readers.
 */
function BoardPeaks({
  entries,
  isYou,
}: {
  entries: readonly LeaderboardEntry[];
  isYou: (entry: LeaderboardEntry) => boolean;
}) {
  const top = entries.slice(0, 3);
  if (top.length === 0) return null;
  return (
    <div
      className="board-peaks"
      aria-hidden="true"
      style={{ '--count': top.length } as CSSProperties}
    >
      {podium(top.length).map((place) => {
        const entry = top[place];
        const you = isYou(entry);
        const style = {
          '--h': HEIGHTS[Math.min(entry.rank, 3) - 1],
          '--tint': you ? 'var(--color-you)' : TINTS[place],
          '--delay': `${RISE_ORDER[place] * 0.15}s`,
        } as CSSProperties;
        return (
          <div
            key={entry.username}
            className={`board-peak${place === 0 ? ' board-peak--first' : ''}`}
            style={style}
          >
            <IslandMark name={entry.username} className="board-peak-island" />
            <p className="board-peak-label">
              <span className="board-peak-name">
                <span className="board-peak-username">{entry.username}</span>
                {you && <span className="board-peak-you"> (you)</span>}
              </span>
              <span className="board-peak-time figure">
                {entry.score < entry.total && `${entry.score}/${entry.total} · `}
                {formatClock(entry.durationMs, { tenths: true })}
              </span>
            </p>
            <svg className="board-peak-mark" viewBox="0 0 10 8">
              <path d="M5 0l5 8H0z" />
            </svg>
            <svg className="board-peak-hill" viewBox="0 0 200 100" preserveAspectRatio="none">
              <path
                className="board-peak-land"
                d="M0 100C50 75 80 4 100 0C122 6 150 72 200 100Z"
                vectorEffect="non-scaling-stroke"
              />
              {[0.28, 0.52, 0.74].map((f) => {
                const y = 100 - 100 * f;
                const half = 100 * (1 - f) * 0.92;
                return (
                  <path
                    key={f}
                    className="board-peak-contour"
                    d={`M${100 - half} ${y}q${half} ${-(4 + f * 3)} ${half * 2} 0`}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}
            </svg>
            <span className="board-peak-rank">{entry.rank}</span>
          </div>
        );
      })}
    </div>
  );
}

export default BoardPeaks;
