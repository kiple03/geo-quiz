import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../auth/authContext';
import type { Voyage, VoyageArrival, VoyageDanger } from '../data/voyage';
import { useVoyageApi } from '../data/voyageContext';
import { playingVoyage, clearArriving, isArriving } from '../game/voyage/keptVoyage';
import { useVoyage } from '../game/voyage/useVoyage';
import { VOYAGE_ID } from '../game/voyage/voyageId';
import { focusInPlace } from '../ui/focusInPlace';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';
import { useNarrow } from '../ui/useNarrow';
import { formatClock } from './format';
import AboutTag from './voyage/AboutTag';
import AnswerSign from './voyage/AnswerSign';
import AboutPage from './voyage/about/AboutPage';
import Countdown from './voyage/Countdown';
import HowTo from './voyage/howto/HowTo';
import Journey, { type JourneyPhase } from './voyage/Journey';
import LoginNote from './voyage/LoginNote';
import Journal from './voyage/journal/Journal';
import { weekOf, weeksOf } from './voyage/journal/layout';
import { journalReady } from './voyage/journal/pictures';
import smallBookUrl from './voyage/journal/small-book.webp';
import DaysInARow from './voyage/lantern/DaysInARow';
import Lantern from './voyage/lantern/Lantern';
import { lanternMood, lanternPictures } from './voyage/lantern/mood';
import { picturesReady } from './voyage/picturesReady';
import { ridePictures } from './voyage/rides/rides';
import { middleOf } from './voyage/rides/trip';
import { leavingPictures } from './voyage/storm/dangers';
import { StormOnPage, StormySky } from './voyage/storm/Storm';
import VoyageBoard from './voyage/VoyageBoard';
import { paintingUrl } from './voyage/scenes';
import signBrokenUrl from './voyage/sign-broken.webp';
import signUrl from './voyage/sign.webp';
import tagUrl from './voyage/tag-leather.webp';
import { NOT_WIDE } from './voyage/wide';
import './VoyageScreen.css';

/** How long the stand-in for the round shows in the made-up weeks. */
const ROUND_MS = 1900;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** What the way there shows: ready before it starts. */
const wayReady = ({ day, scene, way, board }: VoyageArrival) =>
  picturesReady(
    [
      day.picture.url,
      day.veil?.url,
      day.stamp?.url,
      paintingUrl(scene, board.length),
      ...ridePictures(way),
    ].filter((url) => url !== undefined),
  );

/** What only the results' CSS asks for, or it comes after the words on it. The sign is on a wide page. */
const resultsReady = (wide: boolean) =>
  picturesReady([tagUrl, ...lanternPictures('lit'), ...(wide ? [signUrl, signBrokenUrl] : [])]);

/** The journal opens on it for today's stamp. */
const todaysPageReady = (voyage: Voyage) =>
  journalReady({ voyage, days: voyage.days }, [weekOf(weeksOf(voyage), voyage.days.length)]);

/**
 * The Daily voyage at `/voyage` (issue #109, ADR 0068): the journey so far, the way to today's
 * round, and after it the country the player arrives in, its stamp, which they press into their
 * journal, and the day's leaderboard. The small book opens the journal at any time. At night the
 * painting keeps its colours, and paper things the day's ink (`day-colours`), a little dimmed.
 */
function VoyageScreen() {
  const { state } = useAuth();
  const username = state.status === 'user' ? state.user.username : undefined;
  const [visit, setVisit] = useState(0);
  // Another player, another day or another try: a page of its own.
  return (
    <VoyagePage
      key={`${username ?? ''}#${visit}`}
      username={username}
      onAgain={() => setVisit((n) => n + 1)}
    />
  );
}

interface VoyagePageProps {
  username: string | undefined;
  /** Asks for the voyage anew. */
  onAgain: () => void;
}

function VoyagePage({ username, onAgain }: VoyagePageProps) {
  const api = useVoyageApi();
  const { state } = useAuth();
  const narrow = useNarrow(NOT_WIDE);
  const loaded = useVoyage();
  const voyage = loaded.status === 'ready' ? loaded.voyage : null;
  const [arrival, setArrival] = useState<VoyageArrival | null>(null);
  const [phase, setPhase] = useState<JourneyPhase>('waiting');
  /** The journal: shut, open to look through, for today's stamp, or for a day off that was used. */
  const [journal, setJournal] = useState<'shut' | 'reading' | 'pressing' | 'dayOff'>('shut');
  const [stamped, setStamped] = useState(false);
  /** The journal has shown the day off that was used: once is enough. */
  const dayOffShown = useRef(false);
  /** The storms in the journal have been seen. */
  const [stormsOver, setStormsOver] = useState(false);
  const [inRound, setInRound] = useState(false);
  /** The page that tells how the voyage works is open: the journal doesn't open over it. */
  const [readsHowTo, setReadsHowTo] = useState(false);
  /** A Sunday's danger is leaving: the title is in the light again. */
  const [light, setLight] = useState(false);
  /** The painting is there: what comes after it on the page may follow. */
  const [painted, setPainted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [unfinished] = useState(() => playingVoyage(username) !== undefined);
  /** Right after the round the way there is still to be seen; later they are there. */
  const [setsOff, setSetsOff] = useState<boolean>();
  if (voyage && setsOff === undefined) {
    const today = voyage.arrival;
    setSetsOff(today !== null && isArriving(voyage.date));
    if (today && !isArriving(voyage.date)) {
      setArrival(today);
      setPhase('arrived');
      setStamped(true);
    }
  }
  const todayRef = useRef<HTMLElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const bookRef = useRef<HTMLButtonElement>(null);
  const aboutRef = useRef<HTMLDialogElement>(null);
  /** How often the country's page was opened: what it couldn't load it asks for again. */
  const [aboutVisits, setAboutVisits] = useState(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /** Off to the day's country, once its pictures are there. */
  const sail = useCallback(async (to: VoyageArrival, danger: VoyageDanger | null) => {
    await Promise.all([wayReady(to), danger && picturesReady(leavingPictures(danger))]);
    if (!mounted.current) return;
    window.scrollTo?.({ top: 0 });
    setArrival(to);
    setPhase('sailing');
    setSetsOff(false);
  }, []);

  useEffect(() => {
    if (!voyage) return;
    const missed = voyage.days.at(-1);
    if (voyage.arrival) {
      // From the painting they were on.
      if (!setsOff || !painted) return;
      clearArriving();
      void todaysPageReady(voyage);
      void sail(voyage.arrival, voyage.danger);
    } else if (voyage.dayOffUsed && missed && !readsHowTo && !dayOffShown.current) {
      // Once the page has been seen.
      const later = setTimeout(() => {
        dayOffShown.current = true;
        setJournal((now) => (now === 'shut' ? 'dayOff' : now));
        api.dayOffSeen(missed.date);
      }, 900);
      return () => clearTimeout(later);
    }
  }, [api, voyage, setsOff, painted, sail, readsHowTo]);

  // The page comes on screen with the way there: "Skip" is what there is to press.
  useEffect(() => {
    if (phase === 'sailing' && document.activeElement === document.body) {
      focusInPlace(skipRef.current);
    }
  }, [phase]);

  useEffect(() => {
    if (phase === 'sailing') void resultsReady(!narrow);
  }, [phase, narrow]);

  /** The made-up weeks have no round: they arrive by themselves. */
  const pretend = async (arrive: NonNullable<typeof api.arrive>) => {
    setFailed(false);
    setInRound(true);
    if (voyage) void todaysPageReady(voyage);
    try {
      const [to] = await Promise.all([arrive(username ?? null), wait(ROUND_MS)]);
      await sail(to, voyage?.danger ?? null);
    } catch {
      if (mounted.current) setFailed(true);
    }
    if (mounted.current) setInRound(false);
  };

  const arrived = useCallback(() => {
    setPhase('arrived');
    setJournal('pressing');
  }, []);
  const nowPainted = useCallback(() => setPainted(true), []);
  const toLight = useCallback(() => setLight(true), []);
  const journalShut = () => {
    // The storms are seen once; from the next time the missed days are grey.
    const last = voyage?.days.at(-1);
    if (last && voyage?.days.some(({ storm }) => storm)) {
      api.stormsSeen(last.date);
      setStormsOver(true);
    }
    // The start button is gone. The results are taller than the screen, so bringing all of them
    // into view would scroll the painting and its stamp away.
    if (journal === 'pressing') todayRef.current?.focus({ preventScroll: true });
    setJournal('shut');
  };

  const startButton = () => {
    // Until it is known what it says.
    if (phase === 'arrived' || loaded.status === 'loading' || loaded.status === 'none') return null;
    if (phase === 'sailing') {
      return (
        <button ref={skipRef} type="button" className="voyage-start" onClick={arrived}>
          Skip
        </button>
      );
    }
    const { arrive } = api;
    // Finished, and about to set off.
    if (voyage?.arrival && !arrive) return null;
    const isFirstDay = voyage?.days.every(({ early }) => early);
    const label = unfinished
      ? 'Go on with the round'
      : isFirstDay
        ? 'Start your voyage'
        : 'Start today’s voyage';
    if (voyage && !arrive) {
      return (
        <Link to={`/play/${VOYAGE_ID}`} className="voyage-start">
          {label}
        </Link>
      );
    }
    return (
      <button
        type="button"
        className="voyage-start"
        disabled={!voyage || inRound}
        onClick={() => arrive && void pretend(arrive)}
      >
        {label}
      </button>
    );
  };

  const behind = (voyage?.days ?? []).map((day) => (stormsOver ? { ...day, storm: false } : day));
  const results = stamped ? arrival : null;
  const stamp = results?.day.stamp;
  const loginNote = results && state.status === 'anonymous' && <LoginNote until={results.nextAt} />;
  const danger = phase === 'arrived' || !painted ? null : (voyage?.danger ?? null);
  return (
    <div
      className={`voyage${danger && !light ? ' voyage--stormy' : ''}${results ? ' voyage--arrived' : ''}${loaded.status === 'loading' ? ' voyage--loading' : ''}`}
    >
      <PageTitle title={pageTitle('Daily voyage')} />
      {danger && <StormOnPage kind={danger.kind} />}
      <div className="voyage-top">
        {danger && <StormySky kind={danger.kind} />}
        <h1>
          <span>Daily</span> <span>voyage</span>
        </h1>
        <p className="voyage-streak">
          {voyage && (
            <>
              <Lantern mood={lanternMood({ ...voyage, days: behind }, results !== null)} />
              <span>
                <DaysInARow days={(results ?? voyage).streak} />
              </span>
            </>
          )}
        </p>
        <HowTo
          // Another player's page would take its place, or the way there play behind it.
          disabled={loaded.status === 'loading' || inRound || setsOff || phase === 'sailing'}
          onOpen={() => setReadsHowTo(true)}
          onClose={() => setReadsHowTo(false)}
        />
        <button
          ref={bookRef}
          type="button"
          className="voyage-journal"
          aria-label="Your journal"
          disabled={!voyage || phase === 'sailing'}
          onPointerEnter={() =>
            voyage && void journalReady({ voyage, days: voyage.days }, ['months'])
          }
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
          painted={painted}
          onPainted={nowPainted}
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
              <AboutTag
                day={results.day}
                onClick={() => {
                  aboutRef.current?.showModal();
                  setAboutVisits((n) => n + 1);
                }}
              />
              <p>
                <strong className="figure">{results.score}/10</strong>{' '}
                {formatClock(results.durationMs, { tenths: true })}
              </p>
              {!narrow && loginNote}
              <AnswerSign answers={results.answers} day={results.day} />
              <Countdown
                until={results.nextAt}
                over={
                  <button type="button" className="button" onClick={onAgain}>
                    Today’s voyage
                  </button>
                }
              />
            </div>
            {narrow && loginNote}
          </>
        ) : (
          startButton()
        )}
      </section>
      {loaded.status === 'none' && <p className="voyage-failed">There is no voyage today.</p>}
      {(failed || loaded.status === 'error') && (
        <div role="alert" className="voyage-failed">
          <p>The voyage can’t be shown right now.</p>
          <button type="button" className="button" onClick={onAgain}>
            Try again
          </button>
        </div>
      )}
      {voyage && (
        <VoyageBoard
          entries={results?.board ?? voyage.board.slice(0, 10)}
          scene={results?.scene ?? null}
          waits={!painted}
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
            days: arrival ? [...behind, arrival.day] : behind,
            owner: username ?? null,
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
          visits={aboutVisits}
          day={results.day}
          places={results.places}
          middle={middleOf(results)}
        />
      )}
    </div>
  );
}

export default VoyageScreen;
