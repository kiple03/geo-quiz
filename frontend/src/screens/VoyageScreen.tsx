import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/authContext';
import type { Voyage, VoyageArrival } from '../data/voyage';
import { useVoyageApi } from '../data/voyageContext';
import { focusInPlace } from '../ui/focusInPlace';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';
import { formatClock } from './format';
import AboutTag from './voyage/AboutTag';
import AboutPage from './voyage/about/AboutPage';
import Countdown from './voyage/Countdown';
import Journey, { type JourneyPhase } from './voyage/Journey';
import Journal from './voyage/journal/Journal';
import { journalReady, picturesReady } from './voyage/journal/pictures';
import smallBookUrl from './voyage/journal/small-book.webp';
import { ridePictures } from './voyage/rides/rides';
import { middleOf } from './voyage/rides/trip';
import { StormOnPage, StormySky } from './voyage/storm/Storm';
import VoyageBoard from './voyage/VoyageBoard';
import { sceneUrl } from './voyage/wide';
import './VoyageScreen.css';

/** How long the stand-in for the day's round shows. */
const ROUND_MS = 1900;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * The Daily voyage at `/voyage`, a trial (issue #109): the journey so far, the start of today's
 * round, and after it the country the player arrives in, its stamp, which they press into their
 * journal, and the day's leaderboard. The small book opens the journal at any time.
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
  /** The journal: shut, open to look through, for today's stamp, or for a day off that was used. */
  const [journal, setJournal] = useState<'shut' | 'reading' | 'pressing' | 'dayOff'>('shut');
  const [stamped, setStamped] = useState(false);
  const [inRound, setInRound] = useState(false);
  /** A Sunday's danger is leaving: the title is in the light again. */
  const [light, setLight] = useState(false);
  const [failed, setFailed] = useState(false);
  const todayRef = useRef<HTMLElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const bookRef = useRef<HTMLButtonElement>(null);
  const aboutRef = useRef<HTMLDialogElement>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    let later: ReturnType<typeof setTimeout> | undefined;
    api.voyage().then(
      (loaded) => {
        if (!mounted.current) return;
        setVoyage(loaded);
        if (loaded.dayOffUsed) {
          // Once the page has been seen.
          later = setTimeout(() => setJournal((now) => (now === 'shut' ? 'dayOff' : now)), 900);
          void api.dayOffSeen();
        }
        if (!loaded.arrival) return;
        setArrival(loaded.arrival);
        setPhase('arrived');
        setStamped(true);
      },
      () => mounted.current && setFailed(true),
    );
    return () => {
      clearTimeout(later);
      mounted.current = false;
    };
  }, [api]);

  // The start button was disabled in the round, which took the focus from it.
  useEffect(() => {
    const focused = document.activeElement;
    if (
      phase === 'sailing' &&
      !inRound &&
      (focused === document.body || focused === startRef.current)
    ) {
      focusInPlace(startRef.current);
    }
  }, [phase, inRound]);

  const start = async () => {
    setFailed(false);
    setInRound(true);
    // The journal is loaded while the player plays.
    void journalReady(voyage?.days ?? []);
    try {
      const [arrived] = await Promise.all([api.arrive(username), wait(ROUND_MS)]);
      const { picture, stamp } = arrived.day;
      await picturesReady(
        [picture.url, stamp?.url, sceneUrl(arrived.scene), ...ridePictures(arrived.way)].filter(
          (url) => url !== undefined,
        ),
      );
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
    setJournal('pressing');
  }, []);
  const toLight = useCallback(() => setLight(true), []);
  const journalShut = () => {
    // The start button is gone.
    if (journal === 'pressing') focusInPlace(todayRef.current);
    setJournal('shut');
  };

  const results = stamped ? arrival : null;
  const stamp = results?.day.stamp;
  const danger = phase === 'arrived' ? null : (voyage?.danger ?? null);
  const streak = (results ?? voyage)?.streak;
  return (
    <div
      className={`voyage day-colours${danger && !light ? ' voyage--stormy' : ''}${results ? ' voyage--arrived' : ''}`}
    >
      <PageTitle title={pageTitle('Daily voyage')} />
      {danger && <StormOnPage kind={danger.kind} />}
      <div className="voyage-top">
        {danger && <StormySky kind={danger.kind} />}
        {/* The title and the streak read as one sentence. */}
        <h1>
          <span>Daily</span> <span>voyage</span>
        </h1>
        <p className="voyage-streak">
          {streak !== undefined && (
            <>
              <span className="visually-hidden">Voyage </span>
              has lasted <strong>{streak}</strong> {streak === 1 ? 'day' : 'days'}
            </>
          )}
        </p>
        <button
          ref={bookRef}
          type="button"
          className="voyage-journal"
          aria-label="Your journal"
          disabled={!voyage || phase === 'sailing'}
          onPointerEnter={() => voyage && void journalReady(voyage.days)}
          onClick={() => setJournal('reading')}
        >
          <img src={smallBookUrl} alt="" width={106} height={100} />
        </button>
      </div>
      {voyage ? (
        <Journey
          voyage={voyage}
          arrival={arrival}
          phase={phase}
          onArrived={arrived}
          onLight={toLight}
        />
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
              {stamp && <img src={stamp.url} alt={`Stamp: ${results.day.name}`} />}
            </div>
            <div className="voyage-results">
              <p>
                <strong className="figure">{results.score}/10</strong>{' '}
                {formatClock(results.durationMs, { tenths: true })}
              </p>
              <AboutTag day={results.day} onClick={() => aboutRef.current?.showModal()} />
              <Countdown until={results.nextAt} />
            </div>
          </>
        ) : (
          phase !== 'arrived' && (
            <button
              ref={startRef}
              type="button"
              className="voyage-start"
              disabled={!voyage || inRound}
              onClick={phase === 'sailing' ? arrived : start}
            >
              {phase === 'sailing' ? 'Skip' : 'Start today’s voyage'}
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
            <p className="lettering">Ten questions{voyage?.danger && ', all typed'}</p>
            <div className="voyage-round-bar" aria-hidden="true" />
          </div>
        </div>
      )}
      {voyage && journal !== 'shut' && (
        <Journal
          content={{
            voyage,
            days: arrival ? [...voyage.days, arrival.day] : voyage.days,
            owner: username,
            daysOff: (arrival ?? voyage).daysOff,
          }}
          button={bookRef}
          pressing={journal === 'pressing'}
          dayOff={
            journal === 'dayOff'
              ? 'used'
              : journal === 'pressing' && arrival && arrival.daysOff > voyage.daysOff
                ? 'earned'
                : null
          }
          onLeaving={() => setStamped(arrival !== null)}
          onClosed={journalShut}
        />
      )}
      {results && (
        <AboutPage
          ref={aboutRef}
          day={results.day}
          places={results.places}
          middle={middleOf(results)}
        />
      )}
    </div>
  );
}

export default VoyageScreen;
