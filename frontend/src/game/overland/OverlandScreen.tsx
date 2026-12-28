import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { scrollToTop } from '../../app/pageScroll';
import { useAuth } from '../../auth/authContext';
import { isBackFromAuth } from '../../auth/returnTo';
import { useGameData } from '../../data/gameDataContext';
import { warmPaper } from '../../map/paper/paperPress';
import PageTitle from '../../ui/PageTitle';
import { pageTitle } from '../../ui/titles';
import { dropShownResults, shownJourneyAt } from '../shownResults';
import { journeySlot } from './keptJourney';
import { lengthFrom, overlandSearchFor, overlandTitleParts } from './overlandGames';
import OverlandPlay from './OverlandPlay';
import '../fill/FillScreen.css';
import './overland.css';

/** Overland at `/play/overland` (ADR 0080), with its length from the URL. */
function OverlandScreen() {
  useEffect(warmPaper, []);
  const [searchParams] = useSearchParams();
  const length = lengthFrom(searchParams);
  const data = useGameData(['world']);
  const { state: auth } = useAuth();
  const [journeyNumber, setJourneyNumber] = useState(0);
  const player = auth.status === 'user' ? auth.user.username : undefined;
  const location = useLocation();
  const navigate = useNavigate();
  // Back from logging in: a journey kept for saving is shown again.
  const resumeFor = player !== undefined && isBackFromAuth(location) ? player : undefined;
  // One left by a known player goes on only for them (ADR 0029): wait for the session.
  const waiting = journeySlot.waiting(undefined);
  const owner =
    shownJourneyAt(location.key, length, undefined)?.owner ??
    (waiting?.round.length === length ? waiting.owner : undefined);
  const loading = data.status === 'loading' || (auth.status === 'loading' && owner !== undefined);

  return (
    <section className="fill-screen">
      <PageTitle title={pageTitle(...overlandTitleParts(length))} />
      {loading && <p role="status">Loading the map…</p>}
      {data.status === 'error' && (
        <div role="alert">
          <p>Could not load the map.</p>
          <p>{data.error.message}</p>
          <button type="button" className="button" onClick={data.retry}>
            Try again
          </button>
        </div>
      )}
      {!loading && data.status === 'ready' && (
        <OverlandPlay
          // A new key starts a new journey, also when the length changes.
          key={`${length}#${journeyNumber}`}
          data={data.data}
          length={length}
          player={player}
          resumeFor={journeyNumber === 0 ? resumeFor : undefined}
          onNotTheirs={() => setJourneyNumber((n) => n + 1)}
          onPlayAgain={(next) => {
            journeySlot.drop();
            dropShownResults();
            scrollToTop();
            if (next === length) setJourneyNumber((n) => n + 1);
            else navigate({ search: overlandSearchFor(next) }, { replace: true });
          }}
        />
      )}
    </section>
  );
}

export default OverlandScreen;
