import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { journeyBestFor, type JourneyLength, type JourneyScore } from '../../data/overlandResults';
import { useOverlandResultsApi } from '../../data/overlandResultsContext';
import type { GameData } from '../../data/load';
import { randomUuid } from '../engine/random';
import { pauseClock, resumeClock } from '../fill/fillGame';
import { useKeptOnLeaving } from '../fill/useKeptOnLeaving';
import { dropShownResults, keepShownResults, shownJourneyAt } from '../shownResults';
import { useOwnerLeft, useRoundOwner } from '../useOwner';
import { isBegun, isOver, type Journey } from './journey';
import { finishedJourney, journeySlot } from './keptJourney';
import { OVERLAND_ID, overlandSearchFor } from './overlandGames';
import OverlandResults from './OverlandResults';
import OverlandRound from './OverlandRound';
import { bordersOf, fitsBorders, newJourney } from './routes';
import { useOverlandBests } from './useOverlandBests';

interface OverlandPlayProps {
  data: GameData;
  length: JourneyLength;
  /** The logged-in player, if known: someone else's journey never comes back for them. */
  player: string | undefined;
  /** The player who just logged in to save a journey of this length. */
  resumeFor?: string;
  /** The journey turned out to be another player's: they need a new one. */
  onNotTheirs: () => void;
  onPlayAgain: (next: JourneyLength) => void;
}

/** How long the whole route shows on the map before the results come, ms. */
const ARRIVED_MS = 700;

/**
 * One journey of Overland (ADR 0080), then its results. One left unfinished goes on, its clock
 * running at once, and a finished one shows again on Back, a reload, or a login to save it, as in
 * the other games (`fill/FillPlay`).
 */
function OverlandPlay({
  data,
  length,
  player,
  resumeFor,
  onNotTheirs,
  onPlayAgain,
}: OverlandPlayProps) {
  const borders = bordersOf(data.countries);
  const { key: entry } = useLocation();
  // Read once: one to save after a login, else the results shown here before, else one left
  // unfinished. One the borders no longer fit counts as none.
  const playable = <T extends { round: Journey }>(old: T | undefined) =>
    old && fitsBorders(borders, old.round) ? old : undefined;
  const [toSave] = useState(() =>
    resumeFor === undefined ? undefined : playable(finishedJourney(length, resumeFor)),
  );
  const [shown] = useState(() =>
    toSave ? undefined : playable(shownJourneyAt(entry, length, player)),
  );
  const [kept] = useState(() => {
    if (toSave ?? shown) return toSave;
    const left = playable(journeySlot.waiting(player));
    return left?.round.length === length ? left : undefined;
  });
  const [journey, setJourneyState] = useState(() => {
    const old = shown?.round ?? kept?.round;
    if (old) return resumeClock(old, Date.now());
    return newJourney(data.countries, length, Date.now());
  });
  const [journeyId] = useState(() => shown?.id ?? kept?.id ?? randomUuid());
  const { owner, notTheirs } = useRoundOwner(shown?.owner ?? kept?.owner, player, onNotTheirs);
  const journeyRef = useRef(journey);
  const setJourney = (next: Journey) => {
    journeyRef.current = next;
    setJourneyState(next);
  };

  // The best before this journey, read once: "New best" is measured against it.
  const { bests, settled } = useOverlandBests();
  const [bestBefore, setBestBefore] = useState<{ score: JourneyScore | undefined } | undefined>(
    shown?.saved && { score: shown.before },
  );
  if (bestBefore === undefined && settled) {
    setBestBefore({ score: bests ? journeyBestFor(bests, length) : undefined });
  }
  const before = bestBefore?.score;

  const over = isOver(journey);
  const keep = () => {
    const now = journeyRef.current;
    if (!notTheirs && !isOver(now)) {
      journeySlot.keep(pauseClock(now, Date.now()), owner, journeyId);
    }
  };
  useKeptOnLeaving(keep, (leftAt) =>
    setJourney(resumeClock(pauseClock(journeyRef.current, leftAt), Date.now())),
  );
  useEffect(() => {
    if (notTheirs) return;
    if (over) {
      // It isn't waiting any more; one still to be saved is kept by `OwnSaveNote`.
      if (journeySlot.waiting(owner)) journeySlot.drop();
      keepShownResults({ kind: 'journey', entry, id: journeyId, round: journey, owner, before });
    } else if (isBegun(journey)) {
      journeySlot.keep(pauseClock(journey, Date.now()), owner, journeyId);
      dropShownResults();
    }
  }, [journey, over, owner, notTheirs, entry, journeyId, before]);

  const api = useOverlandResultsApi();
  const [showsResults, setShowsResults] = useState(over);
  const goOn = useCallback(
    (next: Journey) => {
      setJourney(next);
      if (!isOver(next)) return;
      // Only a number for the statistics: nothing is told if it fails.
      api.countGame().catch(() => undefined);
      if (next.end === 'gave-up') setShowsResults(true);
    },
    [api],
  );
  useEffect(() => {
    if (!over || showsResults) return;
    const timer = setTimeout(() => setShowsResults(true), ARRIVED_MS);
    return () => clearTimeout(timer);
  }, [over, showsResults]);

  const ownerLeft = useOwnerLeft(owner);
  if (showsResults) {
    return (
      <OverlandResults
        data={data}
        borders={borders}
        journey={journey}
        journeyId={journeyId}
        before={before}
        ready={bestBefore !== undefined && !notTheirs}
        shown={shown}
        owner={owner}
        onPlayAgain={onPlayAgain}
      />
    );
  }
  if (ownerLeft && !over) {
    const start = { pathname: `/games/${OVERLAND_ID}`, search: overlandSearchFor(length) };
    return <Navigate to={start} replace />;
  }
  return <OverlandRound data={data} borders={borders} journey={journey} onChange={goOn} />;
}

export default OverlandPlay;
