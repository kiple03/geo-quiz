import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { cityBestFor } from '../../data/cityResults';
import { useCityResultsApi } from '../../data/cityResultsContext';
import { requireDataset, type GameData } from '../../data/load';
import { randomUuid } from '../engine/random';
import { dropShownResults, keepShownResults, shownCitiesAt } from '../shownResults';
import { useOwnerLeft } from '../useOwner';
import { CITIES_ID, citySearchFor, sameCitySettings, type CitySettings } from './cityGames';
import CityQuestion from './CityQuestion';
import CityResults from './CityResults';
import {
  fitsCities,
  isBegun,
  isOver,
  newCityRound,
  nextCity,
  withGuess,
  withHint,
  type CityRound,
  type CityScore,
} from './cityRound';
import { pickCities, rulesOf } from './cityRules';
import { dropKeptCities, finishedCities, keepCities, waitingCities } from './keptCities';
import { useCityBests } from './useCityBests';

interface CityPlayProps {
  data: GameData;
  settings: CitySettings;
  /** The logged-in player, if known: someone else's round never comes back for them. */
  player: string | undefined;
  /** The player who just logged in to save a round kept for these settings. */
  resumeFor?: string;
  /** The round turned out to be another player's: they need a new one. */
  onNotTheirs: () => void;
  onPlayAgain: (next: CitySettings) => void;
}

/**
 * One round of Find the city (ADR 0078): the questions, then the results. One left with these
 * settings goes on, and one finished shows again on Back, a reload, or a login to save it, as in
 * the other games (`fill/FillPlay`).
 */
function CityPlay({ data, settings, player, resumeFor, onNotTheirs, onPlayAgain }: CityPlayProps) {
  const cities = requireDataset(data, 'cities');
  const byName = useMemo(() => new Map(cities.map((city) => [city.name, city])), [cities]);
  const { key: entry } = useLocation();
  // Read once per round: one to save after a login, else the results shown here before, else one
  // left unfinished.
  // One the cities no longer fit counts as none.
  const playable = <T extends { round: CityRound }>(old: T | undefined) =>
    old && fitsCities(old.round, byName) ? old : undefined;
  const [toSave] = useState(() =>
    resumeFor === undefined ? undefined : playable(finishedCities(settings, resumeFor)),
  );
  const [shown] = useState(() =>
    toSave ? undefined : playable(shownCitiesAt(entry, settings, player)),
  );
  const [kept] = useState(() => {
    if (toSave ?? shown) return toSave;
    const left = playable(waitingCities(player));
    return left && sameCitySettings(left.round, settings) ? left : undefined;
  });
  const [round, setRound] = useState(() => {
    const old = shown?.round ?? kept?.round;
    if (old) return old;
    const rules = rulesOf(settings.choice);
    const regionOf = ({ country }: { country: string }) => data.countriesById.get(country)?.region;
    return newCityRound(
      settings,
      rules,
      pickCities(cities, regionOf, settings.region, rules.cities),
    );
  });
  const [roundId] = useState(() => shown?.id ?? kept?.id ?? randomUuid());

  // Whose round it is, also while the server can't say who plays (ADR 0029).
  const [owner, setOwner] = useState(shown?.owner ?? kept?.owner ?? player);
  if (owner === undefined && player !== undefined) setOwner(player);
  // The session may answer late, and name someone else.
  const notTheirs =
    owner !== undefined && player !== undefined && owner.toLowerCase() !== player.toLowerCase();
  const leaveToOwner = useEffectEvent(onNotTheirs);
  useEffect(() => {
    if (notTheirs) leaveToOwner();
  }, [notTheirs]);

  // The best before this round, read once: "New best" is measured against it.
  const { bests, settled } = useCityBests();
  const [bestBefore, setBestBefore] = useState<{ score: CityScore | undefined } | undefined>(
    shown?.saved && { score: shown.before },
  );
  if (bestBefore === undefined && settled) {
    const best = bests && cityBestFor(bests, settings.region, settings.choice);
    setBestBefore({
      score: best ? { found: best.found, tries: best.tries, km: best.km } : undefined,
    });
  }
  const before = bestBefore?.score;

  const over = isOver(round);
  useEffect(() => {
    if (notTheirs) return;
    if (over) {
      // It isn't waiting any more; one still to be saved is kept by `CitySaveNote`.
      if (waitingCities(owner)) dropKeptCities();
      keepShownResults({ kind: 'cities', entry, id: roundId, round, owner, before });
    } else if (isBegun(round)) {
      keepCities(round, owner, roundId);
      dropShownResults();
    }
  }, [round, over, owner, notTheirs, entry, roundId, before]);

  const api = useCityResultsApi();
  const goOn = useCallback(() => {
    const next = nextCity(round);
    // Only a number for the statistics: nothing is told if it fails.
    if (isOver(next) && !over) api.countGame().catch(() => undefined);
    setRound(next);
  }, [api, round, over]);

  const ownerLeft = useOwnerLeft(owner);
  if (over) {
    return (
      <CityResults
        data={data}
        byName={byName}
        round={round}
        roundId={roundId}
        before={before}
        ready={bestBefore !== undefined && !notTheirs}
        shown={shown}
        owner={owner}
        onPlayAgain={onPlayAgain}
      />
    );
  }
  if (ownerLeft) {
    const start = { pathname: `/games/${CITIES_ID}`, search: citySearchFor(settings) };
    return <Navigate to={start} replace />;
  }
  return (
    <CityQuestion
      data={data}
      round={round}
      city={byName.get(round.cities[round.index])!}
      onGuess={(guess) => setRound(withGuess(round, guess))}
      onHint={() => setRound(withHint(round))}
      onNext={goOn}
    />
  );
}

export default CityPlay;
