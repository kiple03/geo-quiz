import { Link, matchPath, useLocation } from 'react-router';
import { useAuth } from '../auth/authContext';
import {
  fillSearchFor,
  fillSettingsFromSearch,
  fillTitleParts,
  FILL_ID,
  sameSettings as sameFillSettings,
} from '../game/fill/fillSettings';
import { fillKeptAt, waitingFill } from '../game/fill/keptGame';
import { findGameMode } from '../game/modes/registry';
import { sameSettings } from '../game/pendingRound';
import { roundTitleParts } from '../game/roundTitle';
import { roundConfigFromSearch, roundSearchFor } from '../game/settings';
import { roundProgress, useWaitingRound } from '../game/useWaitingRound';
import ScaleBar, { type ScaleSegment } from '../ui/ScaleBar';
import './WaitingStrip.css';

/** What waits, in words, and the way to it. */
interface Waiting {
  what: 'round' | 'map';
  title: string;
  /** "question 4 of 10", "12 of 47". */
  at: string;
  /** A round's progress; a map has no bar. */
  segments?: ScaleSegment[];
  to: { pathname: string; search: string };
  /** Whether this is its own start page, which offers to go on with it. */
  onItsStart: boolean;
}

/** Playing, and the pages that lead back by themselves. */
const WITHOUT_STRIP = ['/play/:id', '/login', '/register'];

/**
 * The strip under the header (ADR 0052): the round or map the player left unfinished, with
 * the way back to it, on every page but the play page, its own start page, and log in and
 * register. With both waiting it shows the one left last. Read on every render, like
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
  const { state: auth } = useAuth();
  const round = useWaitingRound();
  // Not before it's known who plays: it may be someone else's.
  const map =
    auth.status === 'loading'
      ? undefined
      : waitingFill(auth.status === 'user' ? auth.user.username : undefined);
  const start = matchPath('/games/:id', pathname)?.params.id;
  const params = new URLSearchParams(search);

  if (map && (!round || fillKeptAt() > (round.keptAt ?? 0))) {
    return {
      what: 'map',
      title: fillTitleParts(map).join(' · '),
      at: `${map.found.length} of ${map.total}`,
      to: { pathname: `/play/${FILL_ID}`, search: fillSearchFor(map) },
      onItsStart: start === FILL_ID && sameFillSettings(map, fillSettingsFromSearch(params)),
    };
  }
  const config = round?.state.config;
  const mode = findGameMode(config?.modeId);
  if (!round || !config || !mode) return undefined;
  const { question, total, segments } = roundProgress(round);
  return {
    what: 'round',
    title: roundTitleParts(mode, config).join(' · '),
    at: `question ${question} of ${total}`,
    segments,
    to: { pathname: `/play/${mode.id}`, search: roundSearchFor(config) },
    onItsStart: start === mode.id && sameSettings(config, roundConfigFromSearch(mode.id, params)),
  };
}

export default WaitingStrip;
