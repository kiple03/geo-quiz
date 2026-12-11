import { useEffect, useRef } from 'react';
import { Link, matchPath, useLocation } from 'react-router';
import { useWaitingRound } from '../game/useWaitingRound';
import { Wreck } from '../screens/motifs/Wreck';
import DegreeFrame from '../ui/DegreeFrame';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';
import './ErrorPage.css';
import { reloadPage } from './reloadPage';

interface ErrorPageProps {
  error: Error;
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
  const { pathname } = useLocation();
  // A round left on a play page goes on after the reload (ADR 0029). Only there: on any
  // other page, trying again shows that page, not the round.
  const round = useWaitingRound();
  const roundKept = round !== undefined && matchPath('/play/:modeId', pathname) !== null;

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
        This page struck something in Geo Quiz and went down. It was nothing you did.
      </p>
      <DegreeFrame className="error-page-plate">
        <Wreck />
      </DegreeFrame>
      {roundKept && <p>Your round is kept: trying again goes on with it.</p>}
      <div className="error-page-actions">
        <button type="button" className="button button--primary" onClick={reloadPage}>
          <span aria-hidden="true">↻&nbsp;</span>Try again
        </button>
        <Link to="/" className="button">
          <span aria-hidden="true">←&nbsp;</span>Back to the atlas
        </Link>
      </div>
      <details className="error-page-details">
        <summary>Details for a bug report</summary>
        <code>{error.message || error.name}</code>
      </details>
    </section>
  );
}

export default ErrorPage;
