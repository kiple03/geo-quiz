import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { useGameData } from '../../data/gameDataContext';
import { lettersOf } from '../../data/letters';
import CornerGlobe from '../../ui/CornerGlobe';
import PageTitle from '../../ui/PageTitle';
import { pageTitle } from '../../ui/titles';
import '../game.css';
import { COLLECTION_PATH, LETTERS_TITLE } from './letterGames';
import { keptLetterOwner } from './keptLetters';
import LetterPlay from './LetterPlay';
import './LetterScreen.css';
import { useLetterResults } from './useLetterResults';

/** The page a letter of A to Z is played on (ADR 0077), `/play/a-to-z?letter=S`. */
function LetterScreen() {
  const [searchParams] = useSearchParams();
  const dataState = useGameData(['world', 'letterArt']);
  const data = dataState.status === 'ready' ? dataState.data : null;
  const letters = data && lettersOf(data.countries);
  const wanted = searchParams.get('letter')?.toUpperCase();
  const [leftBy] = useState(() => keptLetterOwner(wanted));
  const { results, owner, keep, send, finished } = useLetterResults(letters, leftBy);
  const letter = letters?.find((entry) => entry.letter === wanted);
  if (letters && !letter) return <Navigate to={COLLECTION_PATH} replace />;

  return (
    <section className="game-screen letter-screen">
      <PageTitle
        title={letter ? pageTitle(LETTERS_TITLE, letter.letter) : pageTitle(LETTERS_TITLE)}
      />
      {data && letters && letter && results ? (
        <LetterPlay
          data={data}
          letters={letters}
          letter={letter}
          results={results}
          player={owner}
          onFound={keep}
          onFinished={finished}
          onLeft={send}
        />
      ) : (
        <>
          <div className="game-title-line">
            <h1>{LETTERS_TITLE}</h1>
          </div>
          <div className="round-card">
            <CornerGlobe />
            <div className="round-card-body">
              {dataState.status === 'error' ? (
                <div role="alert">
                  <p>Could not load the game data.</p>
                  <button type="button" className="button" onClick={dataState.retry}>
                    Try again
                  </button>
                </div>
              ) : (
                <p role="status">Loading the game…</p>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export default LetterScreen;
