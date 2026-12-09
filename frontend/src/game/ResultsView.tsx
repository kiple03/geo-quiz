import { Link } from 'react-router';
import { useAuth } from '../auth/authContext';
import type { GameData } from '../data/load';
import CountryFlag from '../flags/CountryFlag';
import type { RoundResult } from './engine/types';
import type { GameMode } from './modes/types';
import RoundSaveNote from './RoundSaveNote';
import { leaderboardLink, roundSearchFor } from './settings';

interface ResultsViewProps {
  /** The id the round is saved under. */
  roundId: string;
  result: RoundResult;
  mode: GameMode;
  data: GameData;
  onPlayAgain: () => void;
}

/**
 * End of a round: the score, whether it was saved, and every question with what the
 * player answered.
 */
function ResultsView({ roundId, result, mode, data, onPlayAgain }: ResultsViewProps) {
  const { state } = useAuth();
  // The round's board (ADR 0014), unless it's on none (several regions) or the API
  // can't be reached.
  const apiReachable = state.status === 'anonymous' || state.status === 'user';
  const board = apiReachable
    ? leaderboardLink(mode.id, result.config.answerMethod, result.config.regions)
    : undefined;
  return (
    <section className="results" aria-labelledby="results-heading">
      <h2 id="results-heading">Round complete</h2>
      <p className="results-score">
        You got <strong>{result.score}</strong> of {result.total} right.
      </p>
      <RoundSaveNote roundId={roundId} result={result} />
      <ol className="results-list">
        {result.answers.map(({ question, answer, typed, correct }, i) => (
          <li key={i} className={correct ? 'results-item--correct' : 'results-item--wrong'}>
            <span className="results-mark">{correct ? '✓' : '✗'}</span>{' '}
            {/* The round is over, so flags give nothing away (ADR 0008). */}
            <CountryFlag data={data} id={question.targetId} />
            {mode.describeQuestion(question, data)}
            {!correct && typed !== undefined && (
              // What was typed, as typed (ADR 0022): also when it named no country.
              <span className="results-answer"> (you typed “{typed}”)</span>
            )}
            {!correct && typed === undefined && (
              <span className="results-answer">
                {' '}
                (you answered <CountryFlag data={data} id={answer} />
                {mode.describeAnswer(answer, data)})
              </span>
            )}
          </li>
        ))}
      </ol>
      <div className="results-actions">
        <button type="button" className="button button--map" onClick={onPlayAgain} autoFocus>
          Play again
        </button>
        {/* Back to the menu with the same region chosen. */}
        <Link
          to={{ pathname: '/', search: roundSearchFor({ regions: result.config.regions }) }}
          className="button"
        >
          Back to menu
        </Link>
        {board && (
          <Link to={board} className="button">
            Leaderboard
          </Link>
        )}
      </div>
    </section>
  );
}

export default ResultsView;
