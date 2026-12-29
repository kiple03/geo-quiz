import { useEffect, useRef } from 'react';
import { Link, matchPath, useLocation } from 'react-router';
import { CITIES_ID, citySettingsFrom, sameCitySettings } from '../game/cities/cityGames';
import { useWaitingCities } from '../game/cities/useWaitingCities';
import { lengthFrom, OVERLAND_ID } from '../game/overland/overlandGames';
import { useWaitingJourney } from '../game/overland/useWaitingJourney';
import { sameSettings } from '../game/pendingRound';
import { roundConfigFromSearch } from '../game/settings';
import { useWaitingRound } from '../game/useWaitingRound';
import { Wreck } from '../screens/motifs/Wreck';
import DegreeFrame from '../ui/DegreeFrame';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';
import { useAtlasSearch } from './atlasSearch';
import './ErrorPage.css';
import { reloadPage } from './reloadPage';

interface ErrorPageProps {
  /** What was thrown: usually an `Error`, but code may throw anything. */
  error: unknown;
}

/** The thrown value's own words, for a bug report. */
function describe(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  return String(error);
}

/**
 * What a screen that crashed shows instead (ADR 0032): run aground, with the wreck on
 * the chart (`Wreck`), a sentence that it was no fault of the player's, "Try again"
 * (reloads the page, so fresh code too) and the way back to the atlas. The error's own
 * message is only in "Details for a bug report". Focus goes to the heading, so a screen
 * reader says what happened.
 */
function ErrorPage({ error }: ErrorPageProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { pathname, search } = useLocation();
  const atlasSearch = useAtlasSearch();
  // A round left on a play page goes on after the reload (ADR 0029), but only on the
  // play page for its own game and settings, as GameScreen decides: anywhere else,
  // trying again shows that page or starts another round.
  const round = useWaitingRound();
  const cities = useWaitingCities()?.round;
  const journey = useWaitingJourney()?.round;
  const id = matchPath('/play/:modeId', pathname)?.params.modeId;
  const params = new URLSearchParams(search);
  const isKept = () => {
    if (id === undefined) return false;
    if (id === CITIES_ID) {
      return cities !== undefined && sameCitySettings(cities, citySettingsFrom(params));
    }
    if (id === OVERLAND_ID) return journey?.length === lengthFrom(params);
    return (
      round !== undefined && sameSettings(round.state.config, roundConfigFromSearch(id, params))
    );
  };

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <section className="error-page">
      <PageTitle title={pageTitle('Something went wrong')} />
      <h1 ref={heading} tabIndex={-1}>
        Run aground
      </h1>
      <p className="error-page-what note">
        This page struck something in Paper Globe and went down. It was nothing you did.
      </p>
      <DegreeFrame className="error-page-plate">
        <Wreck />
      </DegreeFrame>
      {isKept() && (
        <p>
          Your {id === OVERLAND_ID ? 'journey' : 'round'} is kept: trying again goes on with it.
        </p>
      )}
      <div className="error-page-actions">
        <button type="button" className="button button--primary" onClick={reloadPage}>
          <span aria-hidden="true">↻&nbsp;</span>Try again
        </button>
        <Link to={{ pathname: '/', search: atlasSearch }} className="button">
          <span aria-hidden="true">←&nbsp;</span>Back to the atlas
        </Link>
      </div>
      <details className="error-page-details">
        <summary>Details for a bug report</summary>
        <code>{describe(error)}</code>
      </details>
    </section>
  );
}

export default ErrorPage;
