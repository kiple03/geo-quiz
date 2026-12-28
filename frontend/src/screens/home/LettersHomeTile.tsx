import { Link } from 'react-router';
import { useGameData } from '../../data/gameDataContext';
import { lettersOf, TILE_LETTERS } from '../../data/letters';
import { requireDataset } from '../../data/load';
import { COLLECTION_PATH, LETTERS_TITLE } from '../../game/letters/letterGames';
import LetterGlobe from '../../game/letters/LetterGlobe';
import { loadLetterScreens } from '../../game/letters/loadLetterScreens';
import RoughBorder from '../../ui/RoughBorder';
import type { HomeTileProps } from '../gameParts';

/** The game's code, while the player is still on this page. A failure shows on the game's own. */
const preload = () => void loadLetterScreens().catch(() => undefined);

/** "A to Z" on the home page (ADR 0077): three collected letters. */
function LettersHomeTile({ seed }: HomeTileProps) {
  const state = useGameData(['tileLetters']);
  const letters = state.status === 'ready' ? lettersOf(state.data.countries) : [];
  return (
    <Link
      className="home-tile tint-lilac"
      to={COLLECTION_PATH}
      onPointerEnter={preload}
      onFocus={preload}
    >
      <RoughBorder seed={seed} />
      <span className="tile-picture tile-letters">
        {state.status === 'ready' &&
          letters
            .filter(({ letter }) => (TILE_LETTERS as readonly string[]).includes(letter))
            .map((entry) => (
              <LetterGlobe
                key={entry.letter}
                letter={entry}
                land={requireDataset(state.data, 'tileLetters').get(entry.letter)}
                collected
              />
            ))}
      </span>
      <span className="home-tile-name">{LETTERS_TITLE}</span>
    </Link>
  );
}

export default LettersHomeTile;
