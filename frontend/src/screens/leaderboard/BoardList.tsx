import type { ReactNode } from 'react';
import { Link, type To } from 'react-router';
import type { LeaderboardEntry } from '../../data/leaderboards';
import Ink from '../../ui/Ink';
import { IslandMark } from '../../ui/Island';
import { formatBehind, formatClock, isoDuration } from '../format';
import { playerLink } from '../players/playerLink';
import './BoardList.css';

interface BoardListProps {
  entries: readonly LeaderboardEntry[];
  /** The player's own entry, when it is below `entries`. */
  you: LeaderboardEntry | null;
  isYou: (entry: LeaderboardEntry) => boolean;
  /** The list's name for screen readers. */
  title: string;
  /** Names lead to the players' pages, and each perfect round tells how far it is behind the 1st. */
  detailed?: boolean;
  /** A last row, e.g. an invitation to play. */
  children?: ReactNode;
}

/**
 * A board's players as a list (ADR 0063): the rank, the player with their island (ADR 0055),
 * and the time, with the score before it when it isn't full. The player's own row is in the
 * game's darker shade. Colours come from the parent (`--rich`).
 */
export default function BoardList({
  entries,
  you,
  isYou,
  title,
  detailed = false,
  children,
}: BoardListProps) {
  // The best perfect round, which every other perfect round is measured against.
  const leader = entries.at(0);
  const best = detailed && leader?.score === leader?.total ? leader : undefined;
  const row = (entry: LeaderboardEntry, own: boolean) => {
    const player = (
      <>
        <IslandMark name={entry.username} className="board-island" />
        <span className="board-name">{entry.username}</span>
      </>
    );
    const behind =
      best && entry.rank > 1 && entry.score === entry.total
        ? formatBehind(entry.durationMs, best.durationMs)
        : null;
    return (
      <li
        key={entry.username}
        className={own ? 'board-row board-row--you ink-holder' : 'board-row'}
      >
        {own && <Ink kind="row" seed={entry.rank + 3} />}
        <span className="board-rank">{entry.rank}</span>{' '}
        {detailed ? (
          <Link to={own ? '/me' : playerLink(entry.username)} className="board-player">
            {player}
          </Link>
        ) : (
          <span className="board-player">{player}</span>
        )}
        {own && <span className="visually-hidden"> (you)</span>}
        <span className="board-dots" />{' '}
        <span className="board-result">
          <span className="board-time figure">
            {entry.score < entry.total && (
              <span className={detailed && entry.total >= 100 ? 'board-score--long' : undefined}>
                {entry.score}/{entry.total}
                <span className="board-score-dot"> · </span>
              </span>
            )}
            <time dateTime={isoDuration(entry.durationMs, { tenths: true })}>
              {formatClock(entry.durationMs, { tenths: true })}
            </time>
          </span>
          {behind && <span className="board-behind"> {behind}</span>}
        </span>
      </li>
    );
  };
  return (
    // role: Safari doesn't tell a list without markers as one.
    <ol className="board-list" role="list" aria-label={title}>
      {entries.map((entry) => row(entry, isYou(entry)))}
      {you && you.rank > entries.length + 1 && (
        <li className="board-gap" aria-hidden="true">
          · · ·
        </li>
      )}
      {you && row(you, true)}
      {children}
    </ol>
  );
}

/**
 * The dashed row on a board the player isn't on yet: their island and name with "Play", which
 * leads to the game. With no name (logged out, an empty board), the 1st place is free.
 */
export function JoinRow({
  username,
  to,
  label,
}: {
  username: string | null;
  to: To;
  label: string;
}) {
  return (
    <li className="board-join">
      <Link to={to} className="board-row ink-holder" aria-label={label}>
        <Ink kind="dashed" seed={5} />
        <span className="board-rank">{username === null ? 1 : '?'}</span>
        {username !== null && (
          <span className="board-player">
            <IslandMark name={username} className="board-island" />
            <span className="board-name">{username}</span>
          </span>
        )}
        <span className="board-dots" />
        <span className="board-name">Play →</span>
      </Link>
    </li>
  );
}
