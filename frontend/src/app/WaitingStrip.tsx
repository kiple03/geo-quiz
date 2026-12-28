import { Link, matchPath, useLocation } from 'react-router';
import { findModeFor } from '../game/areas/findMode';
import {
  CITIES_ID,
  citySearchFor,
  citySettingsFrom,
  cityTitleParts,
  sameCitySettings,
} from '../game/cities/cityGames';
import { segmentsOf } from '../game/cities/cityRound';
import { useWaitingCities } from '../game/cities/useWaitingCities';
import {
  fillIdOf,
  fillSearchFor,
  fillSettingsAt,
  fillTitleParts,
  sameSettings as sameFillSettings,
} from '../game/fill/fillSettings';
import { fillKeptAt } from '../game/fill/keptGame';
import { useWaitingFill } from '../game/fill/useWaitingFill';
import { findGameMode } from '../game/modes/registry';
import {
  countriesText,
  lengthFrom,
  OVERLAND_ID,
  overlandSearchFor,
  overlandTitleParts,
} from '../game/overland/overlandGames';
import { countOf } from '../game/overland/journey';
import { useWaitingJourney } from '../game/overland/useWaitingJourney';
import { sameSettings } from '../game/pendingRound';
import { roundTitleParts } from '../game/roundTitle';
import { gameIdOf, roundConfigFromSearch, roundSearchFor } from '../game/settings';
import { roundProgress, useWaitingRound } from '../game/useWaitingRound';
import ScaleBar, { type ScaleSegment } from '../ui/ScaleBar';
import './WaitingStrip.css';

/** What waits, in words, and the way to it. */
interface Waiting {
  what: 'round' | 'map' | 'journey';
  title: string;
  /** "question 4 of 10", "city 4 of 10", "12 of 47", "3 countries". */
  at: string;
  /** A round's progress; a map or a journey has no bar. */
  segments?: ScaleSegment[];
  to: { pathname: string; search: string };
  /** Whether this is its own start page, which offers to go on with it. */
  onItsStart: boolean;
}

/** Playing, and the pages that lead back by themselves. */
const WITHOUT_STRIP = ['/play/:id', '/login', '/register'];

/**
 * The strip under the header (ADR 0052): the round, map or journey the player left unfinished, with
 * the way back to it, on every page but the play page, its own start page, and log in and
 * register. With several waiting it shows the one left last. Read on every render, like
 * `useWaitingRound`: what waits only changes on pages without the strip, or with a navigation.
 */
function WaitingStrip() {
  const { pathname } = useLocation();
  const waiting = useWaiting();
  if (!waiting || waiting.onItsStart) return null;
  if (WITHOUT_STRIP.some((path) => matchPath(path, pathname))) return null;
  const { what, title, at, segments, to } = waiting;
  return (
    <section className="waiting-strip" aria-label={`Your waiting ${what}`}>
      <div className="waiting-strip-inner">
        {segments && <ScaleBar className="waiting-strip-bar" segments={segments} />}
        <p className="waiting-strip-text">
          <strong>{title}</strong>{' '}
          <span className="note">
            <span className="waiting-strip-wide">Waiting at </span>
            <span className="waiting-strip-at">{at}</span>
          </span>
        </p>
        <Link to={to} className="waiting-strip-go">
          Go on with the {what}
        </Link>
      </div>
    </section>
  );
}

function useWaiting(): Waiting | undefined {
  const { pathname, search } = useLocation();
  const round = useWaitingRound();
  const map = useWaitingFill();
  const cities = useWaitingCities();
  const journey = useWaitingJourney();
  const start = matchPath('/games/:id', pathname)?.params.id;
  const params = new URLSearchParams(search);

  const lastKept = Math.max(
    round?.keptAt ?? 0,
    map ? fillKeptAt() : 0,
    cities?.keptAt ?? 0,
    journey?.keptAt ?? 0,
  );
  if (journey?.keptAt === lastKept) {
    const { length } = journey.round;
    return {
      what: 'journey',
      title: overlandTitleParts(length).join(' · '),
      at: countriesText(countOf(journey.round)),
      to: { pathname: `/play/${OVERLAND_ID}`, search: overlandSearchFor(length) },
      onItsStart: start === OVERLAND_ID && length === lengthFrom(params),
    };
  }
  if (cities?.keptAt === lastKept) {
    const { round: left } = cities;
    return {
      what: 'round',
      title: cityTitleParts(left).join(' · '),
      at: `city ${left.index + 1} of ${left.cities.length}`,
      segments: segmentsOf(left),
      to: { pathname: `/play/${CITIES_ID}`, search: citySearchFor(left) },
      onItsStart: start === CITIES_ID && sameCitySettings(left, citySettingsFrom(params)),
    };
  }
  if (map && (!round || fillKeptAt() > (round.keptAt ?? 0))) {
    return {
      what: 'map',
      title: fillTitleParts(map).join(' · '),
      at: `${map.found.length} of ${map.total}`,
      to: { pathname: `/play/${fillIdOf(map)}`, search: fillSearchFor(map) },
      onItsStart: sameFillSettings(map, fillSettingsAt(start, params)),
    };
  }
  const config = round?.state.config;
  const mode = findGameMode(config?.modeId) ?? findModeFor(config?.modeId);
  if (!round || !config || !mode) return undefined;
  const { question, total, segments } = roundProgress(round);
  const id = gameIdOf(mode.id);
  return {
    what: 'round',
    title: roundTitleParts(mode, config).join(' · '),
    at: `question ${question} of ${total}`,
    segments,
    to: { pathname: `/play/${id}`, search: roundSearchFor(config) },
    onItsStart: start === id && sameSettings(config, roundConfigFromSearch(id, params)),
  };
}

export default WaitingStrip;
