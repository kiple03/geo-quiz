import type { CSSProperties } from 'react';
import type { LeaderboardEntry } from '../../data/leaderboards';
import Ink from '../../ui/Ink';
import { IslandMark } from '../../ui/Island';
import './BoardPeaks.css';

/** How high the peaks stand, by place (1st, 2nd, 3rd): tied players stand as high. */
const HEIGHTS = [1, 0.76, 0.56];

/** The game's darker shade, lighter by place. */
const TINTS = [100, 72, 50].map(
  (part) => `color-mix(in srgb, var(--rich) ${part}%, var(--color-sheet))`,
);

/** Where each of the top three stands: second, first, third, as on a podium. */
function podium(count: number): number[] {
  if (count >= 3) return [1, 0, 2];
  if (count === 2) return [1, 0];
  return [0];
}

/**
 * A board's top three as three hills in the game's colour (issue #53, ADR 0063): the highest
 * for first place, each with the player's island (ADR 0055), their name and the rank at its
 * foot; the player's own name is on gold when they are 1st.
 * They rise when the board opens or changes (the screen gives each board its own key),
 * the winner first, only with animations on. A picture of the list's first rows, so it is
 * hidden from screen readers.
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
        const gold = entry.rank === 1 && isYou(entry);
        const style = {
          '--h': HEIGHTS[Math.min(entry.rank, 3) - 1],
          '--peak': TINTS[place],
          '--delay': `${place * 0.15}s`,
        } as CSSProperties;
        return (
          <div
            key={entry.username}
            className={`board-peak${place === 0 ? ' board-peak--first' : ''}`}
            style={style}
          >
            <IslandMark name={entry.username} className="board-peak-island" />
            <p className={gold ? 'board-peak-label ink-holder' : 'board-peak-label'}>
              {gold && <Ink kind="word" seed={11} />}
              <span className="board-peak-username">{entry.username}</span>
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
