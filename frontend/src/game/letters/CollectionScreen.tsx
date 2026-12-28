import { Link, useLocation } from 'react-router';
import BackLine from '../../app/BackLine';
import { useAuth } from '../../auth/authContext';
import { authLinkState } from '../../auth/returnTo';
import { useGameData } from '../../data/gameDataContext';
import { lettersOf } from '../../data/letters';
import { requireDataset } from '../../data/load';
import DegreeFrame from '../../ui/DegreeFrame';
import PageTitle from '../../ui/PageTitle';
import { pageTitle } from '../../ui/titles';
import './CollectionScreen.css';
import EngravedTitle from './EngravedTitle';
import { lastLetter } from './keptLetters';
import { letterLink, LETTERS_TITLE } from './letterGames';
import LetterGlobe from './LetterGlobe';
import { nextLetter, useLetterResults } from './useLetterResults';

/**
 * The start page of A to Z (ADR 0077), `/games/a-to-z`: the player's collection, a case with every
 * letter on a small globe. A letter opens its page; the one to play next is outlined.
 */
function CollectionScreen() {
  const location = useLocation();
  const { state: auth } = useAuth();
  const dataState = useGameData(['letterArt']);
  const data = dataState.status === 'ready' ? dataState.data : null;
  const letters = data && lettersOf(data.countries);
  const { results, failed } = useLetterResults(letters);
  const collected = letters?.filter(({ letter }) => results?.get(letter)?.collected).length ?? 0;
  // The last one played, until it is collected, else the one after it.
  const last = letters?.findIndex(({ letter }) => letter === lastLetter()) ?? -1;
  const next =
    letters && results ? nextLetter(letters, results, Math.max(-1, last - 1)) : undefined;

  return (
    <section className="collection-screen">
      <PageTitle title={pageTitle(LETTERS_TITLE)} />
      <div className="collection-halves" aria-hidden="true">
        <span className="collection-half collection-half--west" />
        <span className="collection-half collection-half--east" />
      </div>
      <BackLine />
      <h1 className="visually-hidden">{LETTERS_TITLE}</h1>
      <EngravedTitle />
      {dataState.status === 'loading' && <p role="status">Loading the letters…</p>}
      {dataState.status === 'error' && (
        <div role="alert">
          <p>Could not load the letters.</p>
          <button type="button" className="button" onClick={dataState.retry}>
            Try again
          </button>
        </div>
      )}
      {letters && (
        <div className={`collection${results ? '' : ' collection--waiting'}`} aria-busy={!results}>
          <p className="collection-count">
            <span className="figure">{collected}</span> of {letters.length}
            <span className="visually-hidden"> letters collected</span>
          </p>
          <DegreeFrame className="collection-frame">
            <ul className="collection-case">
              {letters.map((entry) => {
                const { letter, countries } = entry;
                const result = results?.get(letter);
                const has = result?.collected === true;
                const state = has ? ' letter-cell--collected' : '';
                return (
                  <li key={letter}>
                    <Link
                      className={`letter-cell${state}${entry === next ? ' letter-cell--next' : ''}`}
                      to={letterLink(letter)}
                      aria-label={`${letter}, ${labelFor(has, result?.found, countries.length)}`}
                    >
                      <LetterGlobe
                        letter={entry}
                        land={has ? requireDataset(data!, 'letterArt').get(letter) : undefined}
                        collected={has}
                      />
                      {!has && (
                        <span className="letter-cell-count">
                          {result ? `${result.found}/` : ''}
                          {countries.length}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </DegreeFrame>
          {next ? (
            <Link className="button button--map collection-play" to={letterLink(next.letter)}>
              Play {next.letter}
            </Link>
          ) : (
            <p className="collection-whole lettering">The whole world</p>
          )}
          {failed && (
            <p className="note" role="alert">
              Your saved letters can’t be shown right now.
            </p>
          )}
          {auth.status === 'anonymous' && results && results.size > 0 && (
            <p className="note">
              <Link to="/login" state={authLinkState(location)}>
                Log in
              </Link>{' '}
              or{' '}
              <Link to="/register" state={authLinkState(location)}>
                register
              </Link>{' '}
              to keep your letters in your account.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function labelFor(collected: boolean, found: number | undefined, total: number) {
  if (collected) return 'collected';
  const countries = total === 1 ? 'country' : 'countries';
  return found ? `${found} of ${total} ${countries}` : `${total} ${countries}`;
}

export default CollectionScreen;
