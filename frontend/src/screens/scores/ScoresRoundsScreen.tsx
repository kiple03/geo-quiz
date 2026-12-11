import { useId, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { findGameMode, gameModes } from '../../game/modes/registry';
import '../ScoresScreen.css';
import '../scoresTable.css';
import { MoreRounds, RoundsTable, ScoresNotReady } from './ScoresParts';
import { useMyScores } from './useMyScores';
import { gameTitle } from '../format';
import PageTitle from '../../ui/PageTitle';
import { pageTitle } from '../../ui/titles';

/**
 * All the player's rounds, newest first, five more at a time (`/scores/rounds`, issue
 * #53), with a game filter kept in the URL (`?mode=capital`).
 */
function ScoresRoundsScreen() {
  const [searchParams, setSearchParams] = useSearchParams();
  const modeId = findGameMode(searchParams.get('mode') ?? '')?.id;
  const scores = useMyScores(modeId);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const filterId = useId();
  const { result } = scores;
  const ready = result?.status === 'ready' && scores.authStatus === 'user' ? result : null;

  return (
    <section className="scores-screen">
      <p className="scores-back">
        <Link to="/scores">
          <span aria-hidden="true">← </span>My scores
        </Link>
      </p>
      <PageTitle title={pageTitle('All rounds', modeId && gameTitle(modeId), 'My scores')} />
      <h1 id="scores-rounds-heading" ref={headingRef} tabIndex={-1}>
        All rounds
      </h1>
      {/* Kept while a new game's rounds load, so a keyboard player keeps their place on it. */}
      {scores.authStatus === 'user' && (
        <p className="scores-filter">
          <label htmlFor={filterId}>Game</label>
          <select
            id={filterId}
            value={modeId ?? ''}
            onChange={(event) =>
              setSearchParams(event.target.value === '' ? {} : { mode: event.target.value }, {
                replace: true,
              })
            }
          >
            <option value="">Every game</option>
            {gameModes.map((mode) => (
              <option key={mode.id} value={mode.id}>
                {mode.title}
              </option>
            ))}
          </select>
        </p>
      )}
      {ready === null ? (
        <ScoresNotReady scores={scores} heading={headingRef} />
      ) : ready.rounds.length === 0 ? (
        <p>{modeId ? 'No rounds of this game yet.' : 'No saved rounds yet.'}</p>
      ) : (
        <>
          <RoundsTable
            rounds={ready.rounds.slice(0, ready.shown)}
            labelledBy="scores-rounds-heading"
            showGame
            rowsRef={scores.rowsRef}
          />
          <MoreRounds scores={scores} />
        </>
      )}
    </section>
  );
}

export default ScoresRoundsScreen;
