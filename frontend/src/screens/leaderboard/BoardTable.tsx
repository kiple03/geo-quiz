import { useState, type Ref } from 'react';
import { Link } from 'react-router';
import type { Leaderboard, LeaderboardEntry } from '../../data/leaderboards';
import Highlighter from '../../ui/Highlighter';
import { IslandMark } from '../../ui/Island';
import { dateFormat, formatBehind, formatClock, isoDuration } from '../format';
import { playerLink } from '../players/playerLink';
import '../scoresTable.css';

/**
 * A board's table (ADR 0014): rank, player with their island (ADR 0055), score, time and
 * date, each name leading to the player's page (ADR 0060), the player's own row marked, and their place below the top after a gap. Shared by every leaderboard.
 */
export default function BoardTable({
  board,
  title,
  isYou,
}: {
  board: Pick<Leaderboard, 'entries' | 'you'>;
  title: string;
  isYou: (entry: LeaderboardEntry) => boolean;
}) {
  const [youRow, setYouRow] = useState<HTMLTableRowElement | null>(null);
  // The best perfect round, which every other perfect round is measured against.
  const leader = board.entries[0];
  const best = leader && leader.score === leader.total ? leader : null;
  const row = (entry: LeaderboardEntry, you: boolean) => (
    <EntryRow
      key={entry.username}
      entry={entry}
      you={you}
      best={best}
      rowRef={you ? setYouRow : undefined}
    />
  );
  return (
    <div className="scores-table-wrap">
      {youRow && <Highlighter row={youRow} />}
      <table className="scores-table" aria-label={title}>
        <colgroup>
          <col className="scores-col-rank" />
          <col />
          <col className="scores-col-score" />
          <col className="scores-col-time" />
          <col className="scores-col-date scores-wide" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className="scores-number">
              Rank
            </th>
            <th scope="col">Player</th>
            <th scope="col" className="scores-number">
              Score
            </th>
            <th scope="col" className="scores-number">
              Time
            </th>
            <th scope="col" className="scores-wide">
              Date
            </th>
          </tr>
        </thead>
        <tbody>{board.entries.map((entry) => row(entry, isYou(entry)))}</tbody>
        {board.you && (
          // Below the top: the player's own place, after a gap.
          <tbody className="leaderboard-you">
            <tr className="leaderboard-gap" aria-hidden="true">
              <td colSpan={5}>⋯</td>
            </tr>
            {row(board.you, true)}
          </tbody>
        )}
      </table>
    </div>
  );
}

function EntryRow({
  entry,
  you,
  best,
  rowRef,
}: {
  entry: LeaderboardEntry;
  you: boolean;
  best: LeaderboardEntry | null;
  rowRef?: Ref<HTMLTableRowElement>;
}) {
  // Under each perfect round but the first: how far behind the best one it is.
  const behind =
    best && entry.rank > 1 && entry.score === entry.total
      ? formatBehind(entry.durationMs, best.durationMs)
      : null;
  return (
    <tr ref={rowRef} className={you ? 'leaderboard-row--you' : undefined}>
      <td className={`scores-number scores-rank${entry.rank <= 3 ? ' scores-rank--top' : ''}`}>
        {entry.rank}
      </td>
      <td className="scores-lead">
        <span className="scores-lead-line">
          <IslandMark name={entry.username} className="leaderboard-island" />
          {you ? (
            // A long name is cut with "…" before "(you)" is.
            <span className="scores-lead-text leaderboard-you-text">
              <Link to="/me" className="leaderboard-you-name">
                {entry.username}
              </Link>
              <span className="leaderboard-you-label"> (you)</span>
            </span>
          ) : (
            <Link to={playerLink(entry.username)} className="scores-lead-text">
              {entry.username}
            </Link>
          )}
        </span>
      </td>
      <td className="scores-number">
        <strong>{entry.score}</strong> / {entry.total}
      </td>
      <td className="scores-number scores-time">
        <time dateTime={isoDuration(entry.durationMs, { tenths: true })}>
          {formatClock(entry.durationMs, { tenths: true })}
        </time>
        {behind && <span className="scores-behind">{behind}</span>}
      </td>
      <td className="scores-wide">
        <time dateTime={new Date(entry.savedAt).toISOString()}>
          {dateFormat.format(entry.savedAt)}
        </time>
      </td>
    </tr>
  );
}
