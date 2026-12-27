import { useEffect, useRef, type ReactNode } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router';
import BackLine from '../app/BackLine';
import { useAtlasSearch } from '../app/atlasSearch';
import { useAuth } from '../auth/authContext';
import type { AreaBest } from '../data/areaResults';
import type { FillBest } from '../data/fillResults';
import { bestAmong, type SavedRound, type SettingsBest } from '../data/rounds';
import { AREAS_ID, AREAS_TITLE, OTHER_MODES, areaGameText } from '../game/areas/areaGames';
import { useAreaBests } from '../game/areas/useAreaBests';
import { FILL_ID, FILL_TITLE, formatFillClock } from '../game/fill/fillSettings';
import { useFillBests } from '../game/fill/useFillBests';
import { gameModes } from '../game/modes/registry';
import { isFillTile, tileGroups } from '../game/modes/tiles';
import { findRegionByName } from '../game/regions';
import './ScoresScreen.css';
import './scoresTable.css';
import MyPageHead from './progress/MyPageHead';
import PlayerLine from './progress/PlayerLine';
import { Duration, RoundsTable, Score, ScoresNotReady } from './scores/ScoresParts';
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

  const fillBests = useFillBests().bests;
  const areaBests = useAreaBests().bests;
  return (
    <>
      <section className="scores-section" aria-labelledby="scores-games-heading">
        <h2 id="scores-games-heading">Games</h2>
        {bests === null ? (
          <p>Your best rounds can’t be shown right now.</p>
        ) : (
          <div ref={gamesRef}>
            {tileGroups().map(({ group, tiles }) => (
              <GameGroup key={group.id} id={group.id} label={group.label}>
                {tiles.map((tile) =>
                  isFillTile(tile) ? (
                    <FillLine key={tile.id} bests={fillBests} />
                  ) : (
                    tile.modes.map(({ id }) => <ModeLine key={id} modeId={id} bests={bests} />)
                  ),
                )}
              </GameGroup>
            ))}
            <GameGroup id="other" label={OTHER_MODES}>
              <AreasLine bests={areaBests} />
            </GameGroup>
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

/** A game's line: its best, with what it was played on, and how many were played. */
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

/** The line of a game of rounds: its best round over every setting. */
function ModeLine({ modeId, bests }: { modeId: string; bests: readonly SettingsBest[] }) {
  const own = bests.filter((b) => b.modeId === modeId);
  const best = bestAmong(own, () => true);
  const settings = best && own.find((b) => b.best.id === best.id);
  return (
    <GameLine
      id={modeId}
      title={gameModes.find((m) => m.id === modeId)?.title ?? modeId}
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

const sumOf = (bests: readonly { played: number }[]) => bests.reduce((sum, b) => sum + b.played, 0);

/** The one with the largest share right or found, then the fastest. */
const topShare = <T extends { score: number; total: number; durationMs: number }>(
  bests: readonly T[],
) =>
  bests.reduce<T | undefined>((a, b) => {
    if (!a) return b;
    const share = b.score * a.total - a.score * b.total;
    if (share !== 0) return share > 0 ? b : a;
    return b.durationMs < a.durationMs ? b : a;
  }, undefined);

/** Fill the map's line (ADR 0047): its best map over every setting. */
function FillLine({ bests }: { bests: readonly FillBest[] | null }) {
  const best = topShare((bests ?? []).map((b) => ({ ...b.best, score: b.best.found })));
  const area = best?.region ? findRegionByName(best.region)?.label : 'Whole world';
  return (
    <GameLine
      id={FILL_ID}
      title={FILL_TITLE}
      loaded={bests !== null}
      played={sumOf(bests ?? [])}
      best={
        best && {
          ...best,
          time: formatFillClock(best.durationMs),
          on: `${area}, ${best.hard ? 'hard' : 'normal'}`,
        }
      }
    />
  );
}

/** The line of "States and counties" (ADR 0069): its best over both countries and games. */
function AreasLine({ bests }: { bests: readonly AreaBest[] | null }) {
  const best = topShare((bests ?? []).map((b) => b.best));
  return (
    <GameLine
      id={AREAS_ID}
      title={AREAS_TITLE}
      loaded={bests !== null}
      played={sumOf(bests ?? [])}
      best={best && { ...best, time: formatFillClock(best.durationMs), on: areaGameText(best) }}
    />
  );
}

export default ScoresScreen;
