import { Link } from 'react-router';
import { useGameData } from '../../data/gameDataContext';
import { lettersOf } from '../../data/letters';
import { COLLECTION_PATH, LETTERS_TITLE } from '../../game/letters/letterGames';
import { useLetterResults } from '../../game/letters/useLetterResults';
import { Score } from './ScoresParts';

/** The line of A to Z (ADR 0077): how many letters are collected. It leads to the collection. */
function LettersLine() {
  const state = useGameData();
  const letters = state.status === 'ready' ? lettersOf(state.data.countries) : null;
  const { results, failed } = useLetterResults(letters);
  const known = !failed && letters !== null && results !== null;
  const played = known && results.size > 0;
  const score = [...(results?.values() ?? [])].filter(({ collected }) => collected).length;
  return (
    <tr>
      <td className="scores-lead">
        <span className="scores-lead-line">
          <Link to={COLLECTION_PATH} className="scores-lead-text scores-game-link">
            {LETTERS_TITLE}
          </Link>
        </span>
        {played && <span className="scores-sub">letters collected</span>}
      </td>
      {played ? (
        <>
          <td className="scores-number">
            <Score round={{ score, total: letters.length }} />
          </td>
          <td />
        </>
      ) : (
        <td colSpan={2} className="scores-number scores-none">
          {known ? 'not played yet' : ''}
        </td>
      )}
      <td className="scores-wide" />
    </tr>
  );
}

export default LettersLine;
