import { useRef } from 'react';
import { Link, useLocation } from 'react-router';
import BackLine from '../app/BackLine';
import { useAuth } from '../auth/authContext';
import { authLinkState } from '../auth/returnTo';
import { useGameData } from '../data/gameDataContext';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';
import MyPageHead from './progress/MyPageHead';
import PlayerGlobe from './progress/PlayerGlobe';
import { useMyProgress } from './progress/useMyProgress';

/**
 * The player's own page (ADR 0057), `/me`, named "Discoveries" (ADR 0058): a globe of the
 * countries they have discovered, one each for the country, capital and flag games
 * (`?map=capitals`), and the regions beside it (ADR 0059). Its other tab is My scores. Logged
 * out it says what an account gives.
 */
function MyPageScreen() {
  const { state } = useAuth();
  const location = useLocation();
  const headingRef = useRef<HTMLHeadingElement>(null);
  return (
    <section className="my-page">
      <PageTitle title={pageTitle('Discoveries')} />
      <BackLine />
      {state.status === 'user' ? (
        <>
          <MyPageHead headingRef={headingRef} />
          <GlobeTab focusHeading={() => headingRef.current?.focus()} />
        </>
      ) : (
        <>
          <h1>Discoveries</h1>
          {state.status === 'loading' && <p>Loading…</p>}
          {state.status === 'unavailable' && (
            <p>Can’t reach the server right now, so your discoveries can’t be shown.</p>
          )}
          {state.status === 'anonymous' && (
            <p>
              <Link to="/login" state={authLinkState(location)}>
                Log in
              </Link>{' '}
              or{' '}
              <Link to="/register" state={authLinkState(location)}>
                register
              </Link>{' '}
              to get a globe of your own, with the countries you have discovered.
            </p>
          )}
        </>
      )}
    </section>
  );
}

/** The globe once everything is there; until then its place, or why it can't be shown. */
function GlobeTab({ focusHeading }: { focusHeading: () => void }) {
  const { mine, retry } = useMyProgress();
  const data = useGameData(['world']);
  if (mine.status === 'error' || data.status === 'error') {
    const unreachable = mine.status === 'error' && mine.unreachable;
    return (
      <div role="alert" className="my-page-error">
        <p>
          {unreachable
            ? 'Can’t reach the server right now, so your globe can’t be shown.'
            : 'Something went wrong loading your globe.'}
        </p>
        <button
          type="button"
          className="button"
          onClick={() => {
            // The button is about to go.
            focusHeading();
            if (mine.status === 'error') retry();
            if (data.status === 'error') data.retry();
          }}
        >
          Try again
        </button>
      </div>
    );
  }
  if (mine.status !== 'ready' || data.status !== 'ready') {
    return <p className="my-page-loading">Loading your globe…</p>;
  }
  return <PlayerGlobe data={data.data} progress={mine.progress} />;
}

export default MyPageScreen;
