import type { CSSProperties } from 'react';
import { useGameData } from '../../data/gameDataContext';
import { countryName } from '../../data/load';
import type { VoyageArrival } from '../../data/voyage';
import { FlagImage } from '../../flags/CountryFlag';
import './AnswerSign.css';

/** A long name is set smaller, on two lines, to fit its board. */
function sizeOf(name: string): string | undefined {
  if (name.length > 24) return 'voyage-sign-long voyage-sign-longest';
  if (name.length > 14) return 'voyage-sign-long';
  return name.length > 10 ? 'voyage-sign-middle' : undefined;
}

/**
 * The day's ten answers as the boards of a signpost, the day's country last. A miss has a broken
 * board. Only on wide screens: a phone has no room for it beside the leaderboard.
 */
function AnswerSign({ answers, day }: Pick<VoyageArrival, 'answers' | 'day'>) {
  const game = useGameData();
  const nameOf = (id: string) => {
    if (id === day.countryId) return day.name;
    return game.status === 'ready' ? countryName(game.data, id) : '';
  };
  return (
    <ol className="voyage-sign" aria-label="Your answers">
      {answers.map(({ countryId, right }, i) => (
        <li
          key={countryId}
          className={right ? undefined : 'voyage-sign-miss'}
          style={{ '--i': i } as CSSProperties}
        >
          <b role="img" aria-label={right ? 'Right' : 'Wrong'}>
            {right ? '✓' : '✗'}
          </b>
          <FlagImage id={countryId} />
          <span className={sizeOf(nameOf(countryId))}>{nameOf(countryId)}</span>
        </li>
      ))}
    </ol>
  );
}

export default AnswerSign;
