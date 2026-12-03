import { Link } from 'react-router';
import type { GameData } from '../data/load';
import CountryFlag from '../flags/CountryFlag';
import type { RoundResult } from './engine/types';
import type { GameMode } from './modes/types';
import RoundSaveNote from './RoundSaveNote';
import { roundSearchFor } from './settings';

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
  return (
    <section className="results" aria-labelledby="results-heading">
      <h2 id="results-heading">Round complete</h2>
      <p className="results-score">
        You got <strong>{result.score}</strong> of {result.total} right.
      </p>
      <RoundSaveNote roundId={roundId} result={result} />
      <ol className="results-list">
        {result.answers.map(({ question, answer, correct }, i) => (
          <li key={i} className={correct ? 'results-item--correct' : 'results-item--wrong'}>
            <span className="results-mark">{correct ? '✓' : '✗'}</span>{' '}
            {/* The round is over, so flags give nothing away (ADR 0008). */}
            <CountryFlag data={data} id={question.targetId} />
            {mode.describeQuestion(question, data)}
            {!correct && (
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
        <button type="button" className="button button--primary" onClick={onPlayAgain} autoFocus>
          Play again
        </button>
        {/* Back to the menu with the same region chosen. */}
        <Link to={{ pathname: '/', search: roundSearchFor(result.config) }} className="button">
          Back to menu
        </Link>
      </div>
    </section>
  );
}

export default ResultsView;
