import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import BackLine from '../../app/BackLine';
import { useAuth } from '../../auth/authContext';
import { authLinkState } from '../../auth/returnTo';
import { ApiError } from '../../data/api';
import { formatFillClock } from '../../game/fill/fillSettings';
import PageTitle from '../../ui/PageTitle';
import { pageTitle } from '../../ui/titles';
import { dateFormat, isoDuration } from '../format';
import '../ScoresScreen.css';
import '../scoresTable.css';
import { scoresBackState } from './scoresLinks';

type Loaded<Best> =
  | { status: 'ready'; bests: Best[]; games: ListedGame[]; next: string | null }
  | { status: 'error'; message: string };

/** A saved game as the list shows it. */
export interface ListedGame {
  id: string;
  /** What was played: "Europe · Hard". */
  label: string;
  score: number;
  total: number;
  durationMs: number;
  savedAt: number;
}

/** The best game of a cell of the record sheet. */
type SheetBest = Pick<ListedGame, 'score' | 'total' | 'durationMs'>;

interface GameScoresProps<Best extends { played: number }> {
  /** The game's id in the URLs. */
  id: string;
  title: string;
  /** Loads the bests and a page of games; keep it the same between renders. */
  loadBests: () => Promise<Best[]>;
  loadGames: (before?: string) => Promise<{ games: ListedGame[]; next: string | null }>;
  /** What the record sheet shows, before how many were played. */
  lede: string;
  /** One game: "map", "game". */
  noun: string;
  /** The list's heading and its columns of names and scores. */
  gamesHeading: string;
  gameHeading: string;
  scoreHeading: string;
  sheet: {
    /** For screen readers. */
    label: string;
    rowHeading: string;
    rows: readonly { label: string; /** On phones. */ narrow?: string }[];
    columns: readonly string[];
    /** By row and column. */
    bestOf: (bests: readonly Best[], row: number, column: number) => SheetBest | undefined;
  };
}

/**
 * The scores of a game that is not a mode (Fill the map, ADR 0047; "States and counties", ADR
 * 0069): a record sheet with the best game for each of its settings, then the games, newest
 * first, 20 at a time.
 */
function GameScoresPage<Best extends { played: number }>(props: GameScoresProps<Best>) {
  const { id, title, loadBests, loadGames, noun } = props;
  const { state: auth, sessionExpired } = useAuth();
  const location = useLocation();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const username = auth.status === 'user' ? auth.user.username : null;
  const [loaded, setLoaded] = useState<{ for: string; value: Loaded<Best> } | null>(null);
  const [more, setMore] = useState<'idle' | 'loading' | 'failed'>('idle');

  useEffect(() => {
    if (username === null) return;
    let current = true;
    Promise.all([loadBests(), loadGames()]).then(
      ([bests, page]) => {
        if (current) {
          setLoaded({
            for: username,
            value: { status: 'ready', bests, games: page.games, next: page.next },
          });
        }
      },
      (error: unknown) => {
        if (!current) return;
        if (error instanceof ApiError && error.status === 401) sessionExpired();
        setLoaded({
          for: username,
          value: { status: 'error', message: 'Your scores can’t be shown right now.' },
        });
      },
    );
    return () => {
      current = false;
    };
  }, [loadBests, loadGames, username, sessionExpired]);

  const result = loaded && loaded.for === username ? loaded.value : null;

  function showMore() {
    if (result?.status !== 'ready' || result.next === null || more === 'loading') return;
    setMore('loading');
    loadGames(result.next).then(
      (page) => {
        setMore('idle');
        setLoaded((old) =>
          old && old.value.status === 'ready'
            ? {
                ...old,
                value: {
                  ...old.value,
                  games: [...old.value.games, ...page.games],
                  next: page.next,
                },
              }
            : old,
        );
      },
      () => setMore('failed'),
    );
  }

  let content;
  if (auth.status === 'anonymous') {
    content = (
      <p>
        <Link to="/login" state={authLinkState(location)}>
          Log in
        </Link>{' '}
        to see your scores.
      </p>
    );
  } else if (auth.status === 'unavailable') {
    content = <p>Your scores can’t be shown right now.</p>;
  } else if (result === null) {
    content = <p role="status">Loading your scores…</p>;
  } else if (result.status === 'error') {
    content = <p role="alert">{result.message}</p>;
  } else if (result.games.length === 0) {
    content = (
      <p>
        Not played yet. <Link to={`/games/${id}`}>Play {title}</Link>
      </p>
    );
  } else {
    const played = result.bests.reduce((sum, best) => sum + best.played, 0);
    content = (
      <>
        <p className="scores-lede">
          {props.lede} {played} {played === 1 ? noun : `${noun}s`} played.
        </p>
        <RecordSheet bests={result.bests} sheet={props.sheet} />
        <p className="scores-play">
          <Link className="button" to={`/games/${id}`}>
            Play this game
          </Link>
        </p>
        <section className="scores-section" aria-labelledby="game-scores-heading">
          <h2 id="game-scores-heading">{props.gamesHeading}</h2>
          <GamesTable
            games={result.games}
            heading={props.gameHeading}
            scoreHeading={props.scoreHeading}
          />
          {result.next !== null && (
            <button
              type="button"
              className="button scores-more"
              aria-disabled={more === 'loading'}
              onClick={showMore}
            >
              {more === 'loading' ? 'Loading…' : 'Show more'}
            </button>
          )}
          {more === 'failed' && <p role="alert">More can’t be shown right now.</p>}
        </section>
      </>
    );
  }

  return (
    <section className="scores-screen">
      <BackLine parent={{ pathname: '/scores', label: 'My scores', state: scoresBackState(id) }} />
      <PageTitle title={pageTitle(title, 'My scores')} />
      <h1 ref={headingRef} tabIndex={-1}>
        {title}
      </h1>
      {content}
    </section>
  );
}

function RecordSheet<Best extends { played: number }>({
  bests,
  sheet,
}: {
  bests: readonly Best[];
  sheet: GameScoresProps<Best>['sheet'];
}) {
  return (
    <div className="scores-table-wrap">
      <table className="scores-table scores-sheet" aria-label={sheet.label}>
        <colgroup>
          <col />
          {sheet.columns.map((label) => (
            <col key={label} className="scores-col-sheet" />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th scope="col">{sheet.rowHeading}</th>
            {sheet.columns.map((label) => (
              <th key={label} scope="col" className="scores-number">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sheet.rows.map((row, r) => (
            <tr key={row.label}>
              <th scope="row" className="scores-lead">
                <span className="scores-lead-line">
                  <span className="scores-lead-text">
                    {row.narrow ? (
                      <>
                        <span className="scores-wide">{row.label}</span>
                        <span className="scores-narrow">{row.narrow}</span>
                      </>
                    ) : (
                      row.label
                    )}
                  </span>
                </span>
              </th>
              {sheet.columns.map((label, c) => {
                const best = sheet.bestOf(bests, r, c);
                return best ? (
                  <td key={label} className="scores-number scores-sheet-cell">
                    <time className="scores-sheet-time" dateTime={isoDuration(best.durationMs)}>
                      {formatFillClock(best.durationMs)}
                    </time>
                    <span className="scores-sheet-score">
                      <strong>{best.score}</strong> of {best.total}
                    </span>
                  </td>
                ) : (
                  <td key={label} className="scores-number scores-none">
                    <span aria-hidden="true">—</span>
                    <span className="visually-hidden">not played</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GamesTable({
  games,
  heading,
  scoreHeading,
}: {
  games: readonly ListedGame[];
  heading: string;
  scoreHeading: string;
}) {
  return (
    <div className="scores-table-wrap">
      <table className="scores-table" aria-labelledby="game-scores-heading">
        <colgroup>
          <col />
          <col className="scores-col-score" />
          <col className="scores-col-time" />
          <col className="scores-col-date scores-wide" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">{heading}</th>
            <th scope="col" className="scores-number">
              {scoreHeading}
            </th>
            <th scope="col" className="scores-number">
              Time
            </th>
            <th scope="col" className="scores-wide">
              Date
            </th>
          </tr>
        </thead>
        <tbody>
          {games.map((game) => (
            <tr key={game.id}>
              <td className="scores-lead">
                <span className="scores-lead-line">
                  <span className="scores-lead-text">{game.label}</span>
                </span>
              </td>
              <td className="scores-number">
                <strong>{game.score}</strong> / {game.total}
              </td>
              <td className="scores-number scores-time">
                <time dateTime={isoDuration(game.durationMs)}>
                  {formatFillClock(game.durationMs)}
                </time>
              </td>
              <td className="scores-wide">
                <time dateTime={new Date(game.savedAt).toISOString()}>
                  {dateFormat.format(game.savedAt)}
                </time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default GameScoresPage;
