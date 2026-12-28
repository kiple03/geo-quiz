import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Score } from './ScoresParts';

/** A game's line on My scores: its best, with what it was played on, and how many were played. */
function GameLine({
  id,
  title,
  best,
  played,
  loaded = true,
}: {
  id: string;
  title: string;
  best?: { score: number; total: number; time: ReactNode; on: string };
  played: number;
  /** Whether the bests are there: else nothing is said of them. */
  loaded?: boolean;
}) {
  return (
    <tr>
      <td className="scores-lead">
        <span className="scores-lead-line">
          <Link to={`/scores/${id}`} className="scores-lead-text scores-game-link" data-mode={id}>
            {title}
          </Link>
        </span>
        {best && <span className="scores-sub">best: {best.on}</span>}
      </td>
      {best ? (
        <>
          <td className="scores-number">
            <Score round={best} />
          </td>
          <td className="scores-number scores-time">{best.time}</td>
          <td className="scores-number scores-wide">{played}</td>
        </>
      ) : (
        <>
          <td colSpan={2} className="scores-number scores-none">
            {loaded ? 'not played yet' : ''}
          </td>
          <td className="scores-wide" />
        </>
      )}
    </tr>
  );
}

export default GameLine;
