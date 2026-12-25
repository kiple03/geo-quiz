import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/authContext';
import type { Voyage, VoyageArrival } from '../data/voyage';
import { useVoyageApi } from '../data/voyageContext';
import { focusInPlace } from '../ui/focusInPlace';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';
import { formatClock } from './format';
import AtlasPage from './voyage/AtlasPage';
import Journey, { type JourneyPhase } from './voyage/Journey';
import journalUrl from './voyage/journal.svg';
import VoyageBoard from './voyage/VoyageBoard';
import './VoyageScreen.css';

/** How long the stand-in for the day's round shows. */
const ROUND_MS = 1900;
/** Sail without the pictures if they take longer than this. */
const PICTURES_MS = 8000;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The arrival's pictures, ready to be shown without a pause while the boat sails. */
function picturesReady({ day, scene, stamp }: VoyageArrival): Promise<unknown> {
  const urls = [day.picture.url, day.ink?.url, scene, stamp].filter((url) => url !== undefined);
  const decoded = urls.map((url) => {
    const image = new Image();
    image.src = url;
    return typeof image.decode === 'function' ? image.decode().catch(() => {}) : undefined;
  });
  return Promise.race([Promise.all(decoded), wait(PICTURES_MS)]);
}

/**
 * The Daily voyage at `/voyage`, a trial (issue #109): the journey so far, the start of today's
 * round, and after it the country the player arrives in, its stamp and the day's leaderboard.
 * The voyage is made up and the round is a stand-in, until the server has them. Always in the
 * day's colours: the paintings have no night yet.
 */
function VoyageScreen() {
  const api = useVoyageApi();
  const { state } = useAuth();
  const username = state.status === 'user' ? state.user.username : null;
  const [voyage, setVoyage] = useState<Voyage | null>(null);
  const [arrival, setArrival] = useState<VoyageArrival | null>(null);
  const [phase, setPhase] = useState<JourneyPhase>('waiting');
  const [inRound, setInRound] = useState(false);
  const [failed, setFailed] = useState(false);
  const todayRef = useRef<HTMLElement>(null);
  const atlasRef = useRef<HTMLDialogElement>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    api.voyage().then(
      (loaded) => mounted.current && setVoyage(loaded),
      () => mounted.current && setFailed(true),
    );
    return () => {
      mounted.current = false;
    };
  }, [api]);

  const start = async () => {
    setFailed(false);
    setInRound(true);
    try {
      const [arrived] = await Promise.all([api.arrive(username), wait(ROUND_MS)]);
      await picturesReady(arrived);
      if (!mounted.current) return;
      window.scrollTo?.({ top: 0 });
      setArrival(arrived);
      setPhase('sailing');
    } catch {
      if (mounted.current) setFailed(true);
    }
    if (mounted.current) setInRound(false);
  };

  const arrived = useCallback(() => {
    setPhase('arrived');
    // The start button is gone.
    focusInPlace(todayRef.current);
  }, []);

  const results = phase === 'arrived' ? arrival : null;
  const streak = (results ?? voyage)?.streak;
  return (
    <div className="voyage">
      <PageTitle title={pageTitle('Daily voyage')} />
      <div className="voyage-top">
        <h1>Daily voyage</h1>
        <p className="voyage-streak">
          {streak !== undefined && (
            <>
              Voyage has lasted <strong className="figure">{streak}</strong>{' '}
              {streak === 1 ? 'day' : 'days'}
            </>
          )}
        </p>
        <img className="voyage-journal" src={journalUrl} alt="" width={78} height={78} />
      </div>
      {voyage ? (
        <Journey voyage={voyage} arrival={arrival} phase={phase} onArrived={arrived} />
      ) : (
        <div className="journey" />
      )}
      <section
        ref={todayRef}
        className={`voyage-today${results ? ' voyage-today--arrived' : ''}`}
        aria-label={results ? `You have arrived: ${results.day.name}` : 'Today'}
        tabIndex={-1}
      >
        {results ? (
          <>
            <div className="voyage-stamp">
              <img src={results.stamp} alt={`Stamp: ${results.day.name}`} />
            </div>
            <div className="voyage-results">
              <p>
                <strong className="figure">{results.score}/10</strong>{' '}
                {formatClock(results.durationMs, { tenths: true })}
              </p>
              <button
                type="button"
                className="button"
                onClick={() => atlasRef.current?.showModal()}
              >
                About {results.day.name.replace(/^The /, 'the ')}
              </button>
              <Countdown until={results.nextAt} />
            </div>
          </>
        ) : (
          phase === 'waiting' && (
            <button
              type="button"
              className="voyage-start"
              disabled={!voyage || inRound}
              onClick={start}
            >
              Start today’s voyage
            </button>
          )
        )}
      </section>
      {failed && (
        <p role="alert" className="voyage-failed">
          The voyage can’t be shown right now. Try again in a moment.
        </p>
      )}
      {voyage && (
        <VoyageBoard
          entries={results?.board ?? voyage.board.slice(0, 10)}
          scene={results?.scene ?? null}
        />
      )}
      {inRound && (
        <div className="voyage-round" role="status">
          <div>
            <p className="lettering">Ten questions</p>
            <div className="voyage-round-bar" aria-hidden="true" />
          </div>
        </div>
      )}
      {results && <AtlasPage ref={atlasRef} day={results.day} atlas={results.atlas} />}
    </div>
  );
}

/** The time until the next voyage. */
function Countdown({ until }: { until: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, Math.round((until - now) / 1000));
  const parts = [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60];
  return (
    <p className="voyage-next">
      <svg viewBox="0 0 20 24" aria-hidden="true" focusable="false">
        <path d="M3 1.5h14M3 22.5h14M4.5 2c0 6 5.5 6.5 5.5 10S4.5 16 4.5 22M15.5 2c0 6-5.5 6.5-5.5 10s5.500 4 5.500 10" />
        <path d="M7 21c0-3 6-3 6 0z" fill="currentColor" />
      </svg>
      <span className="visually-hidden">Next voyage in </span>
      <time>{parts.map((part) => String(part).padStart(2, '0')).join(':')}</time>
    </p>
  );
}

export default VoyageScreen;
