import { Link, useLocation } from 'react-router';
import BackLine from '../../app/BackLine';
import { useAuth } from '../../auth/authContext';
import { authLinkState } from '../../auth/returnTo';
import { useGameData } from '../../data/gameDataContext';
import { lettersOf } from '../../data/letters';
import { requireDataset } from '../../data/load';
import { useNarrow } from '../../ui/useNarrow';
import PageTitle from '../../ui/PageTitle';
import { pageTitle } from '../../ui/titles';
import '../start/StartScreen.css';
import './CollectionScreen.css';
import LetterBook from './LetterBook';
import { letterLink, LETTERS_TITLE } from './letterGames';
import LetterGlobe from './LetterGlobe';
import { useLetterResults } from './useLetterResults';

/** No room for the open book (LetterBook.css). */
const FLAT = '(max-width: 65rem)';

/**
 * The start page of A to Z (ADR 0077), `/games/a-to-z`: the player's collection, an atlas with
 * every letter on a small globe. Pressing a letter plays it.
 */
function CollectionScreen() {
  const location = useLocation();
  const open = !useNarrow(FLAT);
  const { state: auth } = useAuth();
  const dataState = useGameData(['letterArt']);
  const data = dataState.status === 'ready' ? dataState.data : null;
  const letters = data && lettersOf(data.countries);
  const { results, failed } = useLetterResults(letters);
  const collected = letters?.filter(({ letter }) => results?.get(letter)?.collected).length ?? 0;
  const count = letters && (
    <p className="letter-book-count">
      <span className="figure">{collected}</span> of {letters.length}
      <span className="visually-hidden"> letters collected</span>
    </p>
  );

  return (
    <section className="start-screen tint-mint collection-screen">
      <PageTitle title={pageTitle(LETTERS_TITLE)} />
      <div className="start-sheet">
        <div className="start-body" data-waiting={results ? undefined : ''}>
          <div className="start-head">
            <BackLine />
            <div className="collection-title">
              <h1 className="start-title">
                <span className="start-tint" aria-hidden="true" />
                {LETTERS_TITLE}
              </h1>
              {!open && count}
              <p className="collection-how note">Pick a letter, name its countries.</p>
            </div>
          </div>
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
            <div className="collection" aria-busy={!results}>
              <LetterBook open={open} count={count}>
                {letters.map((entry) => {
                  const { letter, countries } = entry;
                  const result = results?.get(letter);
                  const has = result?.collected === true;
                  const state = has ? ' letter-cell--collected' : '';
                  return (
                    <li key={letter}>
                      <Link
                        className={`letter-cell${state}`}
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
              </LetterBook>
              {results && collected === letters.length && (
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
        </div>
      </div>
    </section>
  );
}

function labelFor(collected: boolean, found: number | undefined, total: number) {
  if (collected) return 'collected';
  const countries = total === 1 ? 'country' : 'countries';
  return found ? `${found} of ${total} ${countries}` : `${total} ${countries}`;
}

export default CollectionScreen;
