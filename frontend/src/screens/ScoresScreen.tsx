import { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router';
import BackLine from '../app/BackLine';
import { useAtlasSearch } from '../app/atlasSearch';
import type { FillBest } from '../data/fillResults';
import { bestAmong, roundTotals, type SavedRound, type SettingsBest } from '../data/rounds';
import { FILL_ID, FILL_TITLE, formatFillClock } from '../game/fill/fillSettings';
import { useFillBests } from '../game/fill/useFillBests';
import { gameModes } from '../game/modes/registry';
import { isFillTile, tileGroups } from '../game/modes/tiles';
import { findRegionByName } from '../game/regions';
import './ScoresScreen.css';
import './scoresTable.css';
import { Duration, RoundsTable, Score, ScoresNotReady } from './scores/ScoresParts';
import { BY_METHOD, regionsText, type BackFromGame } from './scores/scoresLinks';
import { useMyScores } from './scores/useMyScores';
import { focusInPlace } from '../ui/focusInPlace';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';

/** How many of the latest rounds the contents page shows. */
const LATEST = 3;

/**
 * "My scores" (issue #53): a contents page, as an atlas's. Totals, then one line per
 * game in the home page's groups with its best round and how many rounds were played,
 * each opening the game's own page (`/scores/:modeId`), then the latest rounds and a
 * link to all of them. Logged out, it offers to log in and comes back here afterwards.
 */
function ScoresScreen() {
  const scores = useMyScores();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { result } = scores;
  return (
    <section className="scores-screen">
      <PageTitle title={pageTitle('My scores')} />
      <BackLine />
      <h1 ref={headingRef} tabIndex={-1}>
        My scores
      </h1>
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
  const totals = bests && roundTotals(bests);
  // Of today's games: one this version no longer has counts in the rounds, not here.
  const gamesTried = bests && new Set(bests.map((b) => b.modeId).filter(isKnownGame)).size;
  return (
    <>
      {totals && totals.rounds > 0 && (
        <dl className="scores-totals">
          <div>
            <dt>rounds played</dt>
            <dd className="figure">{totals.rounds}</dd>
          </div>
          <div>
            <dt>games tried</dt>
            <dd className="figure">
              {gamesTried} of {gameModes.length}
            </dd>
          </div>
          <div>
            <dt>perfect rounds</dt>
            <dd className="figure">{totals.perfect}</dd>
          </div>
        </dl>
      )}
      <section className="scores-section" aria-labelledby="scores-games-heading">
        <h2 id="scores-games-heading">Games</h2>
        {bests === null ? (
          <p>Your best rounds can’t be shown right now.</p>
        ) : (
          <div ref={gamesRef}>
            {tileGroups().map(({ group, tiles }) => (
              <GameGroup
                key={group.id}
                id={group.id}
                label={group.label}
                modeIds={tiles.flatMap((tile) =>
                  isFillTile(tile) ? [FILL_ID] : tile.modes.map((mode) => mode.id),
                )}
                bests={bests}
                fillBests={fillBests}
              />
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
  modeIds,
  bests,
  fillBests,
}: {
  id: string;
  label: string;
  modeIds: string[];
  bests: readonly SettingsBest[];
  fillBests: readonly FillBest[] | null;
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
          <tbody>
            {modeIds.map((modeId) => {
              if (modeId === FILL_ID) return <FillLine key={modeId} bests={fillBests} />;
              const own = bests.filter((b) => b.modeId === modeId);
              const best = bestAmong(own, () => true);
              const settings = best && own.find((b) => b.best.id === best.id);
              const played = own.reduce((sum, b) => sum + b.played, 0);
              const title = gameModes.find((m) => m.id === modeId)?.title ?? modeId;
              return (
                <tr key={modeId}>
                  <td className="scores-lead">
                    <span className="scores-lead-line">
                      <Link
                        to={`/scores/${modeId}`}
                        className="scores-lead-text scores-game-link"
                        data-mode={modeId}
                      >
                        {title}
                      </Link>
                    </span>
                    {best && settings && (
                      <span className="scores-sub">
                        best: {regionsText(best.regions, best.territories)},{' '}
                        {BY_METHOD[settings.method]}
                      </span>
                    )}
                  </td>
                  {best ? (
                    <>
                      <td className="scores-number">
                        <Score round={best} />
                      </td>
                      <td className="scores-number scores-time">
                        <Duration ms={best.durationMs} />
                      </td>
                      <td className="scores-number scores-wide">{played}</td>
                    </>
                  ) : (
                    <>
                      <td colSpan={2} className="scores-number scores-none">
                        not played yet
                      </td>
                      <td className="scores-wide" />
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/**
 * Fill the map's line (ADR 0047): its best map over every setting (the largest share of the
 * map, then the fastest) and how many maps were played.
 */
function FillLine({ bests }: { bests: readonly FillBest[] | null }) {
  const best = bests?.reduce<FillBest | undefined>((a, b) => {
    if (!a) return b;
    const share = b.best.found * a.best.total - a.best.found * b.best.total;
    if (share !== 0) return share > 0 ? b : a;
    return b.best.durationMs < a.best.durationMs ? b : a;
  }, undefined);
  const played = bests?.reduce((sum, b) => sum + b.played, 0) ?? 0;
  const area =
    best && (best.region === null ? 'Whole world' : findRegionByName(best.region)?.label);
  return (
    <tr>
      <td className="scores-lead">
        <span className="scores-lead-line">
          <Link
            to={`/scores/${FILL_ID}`}
            className="scores-lead-text scores-game-link"
            data-mode={FILL_ID}
          >
            {FILL_TITLE}
          </Link>
        </span>
        {best && (
          <span className="scores-sub">
            best: {area}, {best.hard ? 'hard' : 'normal'}
          </span>
        )}
      </td>
      {best ? (
        <>
          <td className="scores-number">
            <Score round={{ score: best.best.found, total: best.best.total }} />
          </td>
          <td className="scores-number scores-time">{formatFillClock(best.best.durationMs)}</td>
          <td className="scores-number scores-wide">{played}</td>
        </>
      ) : (
        <>
          <td colSpan={2} className="scores-number scores-none">
            {bests === null ? '' : 'not played yet'}
          </td>
          <td className="scores-wide" />
        </>
      )}
    </tr>
  );
}

const isKnownGame = (modeId: string) => gameModes.some((mode) => mode.id === modeId);

export default ScoresScreen;
