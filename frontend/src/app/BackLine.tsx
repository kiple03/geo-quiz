import type { MouseEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { isPlainClick } from '../ui/isPlainClick';
import { useAtlasSearch } from './atlasSearch';
import './BackLine.css';
import { useCameFrom, type CameFrom } from './cameFrom';
import { useWayBack } from './wayBack';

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
  const atlas = { pathname: '/', search: useAtlasSearch(), label: 'Back to the atlas' };
  const up: ParentPage = parent ?? atlas;
  const from = useCameFrom();
  const wayBack = useWayBack();

  let label = up.label;
  let back: CameFrom | undefined;
  // Never to this page itself, nor down to a page below it.
  if (from && from.pathname !== pathname && !from.pathname.startsWith(`${pathname}/`)) {
    if (from.pathname === up.pathname) {
      // The page above. A link of its own if it is to open otherwise than it was left.
      const asLeft = from.search.replace(/^\?/, '') === (up.search ?? '');
      if (asLeft && up.state === undefined) back = from;
    } else if (wayBack) {
      label = wayBack.label;
      back = from;
    }
  }

  const goBack = (event: MouseEvent) => {
    if (!isPlainClick(event)) return;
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

export default BackLine;
