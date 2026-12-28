import { useEffect, useRef, type ReactNode } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router';
import BackLine from '../app/BackLine';
import { useAtlasSearch } from '../app/atlasSearch';
import { useAuth } from '../auth/authContext';
import { bestAmong, type SavedRound, type SettingsBest } from '../data/rounds';
import { gameGroups, isOwnGame } from '../game/games';
import type { GameMode } from '../game/modes/types';
import { gameParts } from './gameParts';
import './ScoresScreen.css';
import './scoresTable.css';
import GameLine from './scores/GameLine';
import { sumOf } from './scores/bestLines';
import MyPageHead from './progress/MyPageHead';
import PlayerLine from './progress/PlayerLine';
import { Duration, RoundsTable, ScoresNotReady } from './scores/ScoresParts';
import { BY_METHOD, regionsText, type BackFromGame } from './scores/scoresLinks';
import { useMyScores } from './scores/useMyScores';
import { focusInPlace } from '../ui/focusInPlace';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';

/** How many of the latest rounds the contents page shows. */
const LATEST = 3;

/**
 * "My scores" (issue #53): a contents page, as an atlas's, and the second tab of the player's
 * pages (ADR 0057), under the player's name and totals. One line per
 * game in the home page's groups with its best round and how many rounds were played,
 * each opening the game's own page (`/scores/:modeId`), then the latest rounds and a
 * link to all of them. Logged out, it offers to log in and comes back here afterwards.
 */
function ScoresScreen() {
  const { state } = useAuth();
  const user = state.status === 'user' ? state.user : null;
  const scores = useMyScores();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { result } = scores;
  return (
    <section className="scores-screen">
      <PageTitle title={pageTitle('My scores')} />
      <BackLine />
      {user ? (
        <>
          <MyPageHead headingRef={headingRef} />
          <PlayerLine
            username={user.username}
            bests={result?.status === 'ready' ? result.bests : null}
          />
        </>
      ) : (
        <h1 ref={headingRef} tabIndex={-1}>
          My scores
        </h1>
      )}
      {result?.status === 'ready' && scores.authStatus === 'user' ? (
        <Contents bests={result.bests} latest={result.rounds.slice(0, LATEST)} />
      ) : (
        <ScoresNotReady scores={scores} heading={headingRef} />
      )}
    </section>
  );
}

function Contents({
  bests,
  latest,
}: {
  bests: SettingsBest[] | null;
  latest: readonly SavedRound[];
}) {
  const location = useLocation();
  const atlasSearch = useAtlasSearch();
  const navigationType = useNavigationType();
  const gamesRef = useRef<HTMLDivElement>(null);
  const backFrom = (location.state as Partial<BackFromGame> | null)?.scoresGame;

  // "← My scores" on a game's page: focus its line, where the player left. The browser's
  // Back and a reload come here with the same state; they put the page where it was
  // (app/pageScroll), so the focus mustn't move it.
  useEffect(() => {
    if (backFrom === undefined) return;
    const links = gamesRef.current?.querySelectorAll<HTMLAnchorElement>('a[data-mode]') ?? [];
    const line = [...links].find((link) => link.dataset.mode === backFrom);
    if (navigationType === 'POP') line?.focus({ preventScroll: true });
    else focusInPlace(line ?? null);
  }, [backFrom, navigationType]);

  return (
    <>
      <section className="scores-section" aria-labelledby="scores-games-heading">
        <h2 id="scores-games-heading">Games</h2>
        {bests === null ? (
          <p>Your best rounds can’t be shown right now.</p>
        ) : (
          <div ref={gamesRef}>
            {gameGroups.map(({ group, games }) => (
              <GameGroup key={group.id} id={group.id} label={group.label}>
                {games.map((game) => {
                  if (!isOwnGame(game)) {
                    return game.modes.map((mode) => (
                      <ModeLine key={mode.id} mode={mode} bests={bests} />
                    ));
                  }
                  const { ScoresLine } = gameParts[game.id];
                  return <ScoresLine key={game.id} />;
                })}
              </GameGroup>
            ))}
          </div>
        )}
      </section>
      <section className="scores-section" aria-labelledby="scores-latest-heading">
        <h2 id="scores-latest-heading">Latest rounds</h2>
        {latest.length === 0 ? (
          <p>
            No saved rounds yet. Play one from the{' '}
            <Link to={{ pathname: '/', search: atlasSearch }}>atlas</Link>, and it’s saved here when
            you finish.
          </p>
        ) : (
          <>
            <RoundsTable rounds={latest} labelledBy="scores-latest-heading" showGame />
            <p className="scores-all-link">
              <Link to="/scores/rounds">All rounds</Link>
            </p>
          </>
        )}
      </section>
    </>
  );
}

/** One of the home page's groups: a line per game, with its best round or "not played yet". */
function GameGroup({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  /** The rows, in order. */
  children: ReactNode;
}) {
  const headingId = `scores-group-${id}`;
  return (
    <>
      <h3 id={headingId} className="scores-group">
        {label}
      </h3>
      <div className="scores-table-wrap">
        <table className="scores-table" aria-labelledby={headingId}>
          <colgroup>
            <col />
            <col className="scores-col-score" />
            <col className="scores-col-time" />
            <col className="scores-col-count scores-wide" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Game</th>
              <th scope="col" className="scores-number">
                Best
              </th>
              <th scope="col" className="scores-number">
                Time
              </th>
              <th scope="col" className="scores-number scores-wide">
                Rounds
              </th>
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </>
  );
}

/** The line of a game of rounds: its best round over every setting. */
function ModeLine({ mode, bests }: { mode: GameMode; bests: readonly SettingsBest[] }) {
  const own = bests.filter((b) => b.modeId === mode.id);
  const best = bestAmong(own, () => true);
  const settings = best && own.find((b) => b.best.id === best.id);
  return (
    <GameLine
      id={mode.id}
      title={mode.title}
      played={sumOf(own)}
      best={
        best &&
        settings && {
          score: best.score,
          total: best.total,
          time: <Duration ms={best.durationMs} />,
          on: `${regionsText(best.regions, best.territories)}, ${BY_METHOD[settings.method]}`,
        }
      }
    />
  );
}

export default ScoresScreen;
