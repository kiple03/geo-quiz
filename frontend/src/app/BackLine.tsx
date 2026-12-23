import type { MouseEvent } from 'react';
import { Link, matchPath, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/authContext';
import { FILL_ID, FILL_TITLE } from '../game/fill/fillSettings';
import { findGameMode } from '../game/modes/registry';
import { shownResultsAt } from '../game/shownResults';
import { useAtlasSearch } from './atlasSearch';
import './BackLine.css';
import { useCameFrom, type CameFrom } from './cameFrom';

interface ParentPage {
  pathname: string;
  search?: string;
  label: string;
  /** Router state for the parent page, e.g. which line gets the focus. */
  state?: unknown;
}

interface BackLineProps {
  /** The page above this one; by default the atlas (the home page, at the last region). */
  parent?: ParentPage;
}

/**
 * The line above a page's heading (ADR 0052): "← Back to …" the page the player came from,
 * else the page above this one. Going back to where they came from is the browser's Back, so
 * that page is as they left it, finished results included. A round left unfinished is not
 * offered here: the strip under the header leads to it.
 */
function BackLine({ parent }: BackLineProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { state: auth } = useAuth();
  const username = auth.status === 'user' ? auth.user.username : undefined;
  const atlas = { pathname: '/', search: useAtlasSearch(), label: 'Back to the atlas' };
  const up: ParentPage = parent ?? atlas;
  const from = useCameFrom();

  let label = up.label;
  let back: CameFrom | undefined;
  // Never to this page itself, nor down to a page below it.
  if (from && from.pathname !== pathname && !from.pathname.startsWith(`${pathname}/`)) {
    if (from.pathname === up.pathname) {
      // The page above. A link of its own if it is to open otherwise than it was left.
      const asLeft = from.search.replace(/^\?/, '') === (up.search ?? '');
      if (asLeft && up.state === undefined) back = from;
    } else {
      const name = labelFor(from, username);
      if (name) {
        label = name;
        back = from;
      }
    }
  }

  const goBack = (event: MouseEvent) => {
    // Not a click that opens the page in a new tab or window.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    navigate(-1);
  };

  return (
    <p className="back-line">
      <Link
        to={{ pathname: (back ?? up).pathname, search: (back ?? up).search }}
        state={back ? undefined : up.state}
        onClick={back && goBack}
      >
        <span aria-hidden="true">← </span>
        {label}
      </Link>
    </p>
  );
}

const PAGES: readonly [path: string, label: string][] = [
  ['/', 'Back to the atlas'],
  ['/leaderboard', 'Back to the leaderboards'],
  ['/leaderboard/:id', 'Back to the leaderboard'],
  ['/me', 'Back to your page'],
  ['/scores/*', 'Back to your scores'],
  ['/settings', 'Back to settings'],
  ['/account', 'Back to your account'],
  ['/privacy', 'Back to the privacy page'],
];

/** The words for a page the player came from; undefined for one that isn't gone back to. */
function labelFor({ key, pathname }: CameFrom, username: string | undefined) {
  if (matchPath('/play/:id', pathname)) {
    return shownResultsAt(key, username) && 'Back to your results';
  }
  const game = matchPath('/games/:id', pathname)?.params.id;
  if (game) {
    const title = game === FILL_ID ? FILL_TITLE : findGameMode(game)?.title;
    return title && `Back to ${title}`;
  }
  return PAGES.find(([path]) => matchPath(path, pathname))?.[1];
}

export default BackLine;
