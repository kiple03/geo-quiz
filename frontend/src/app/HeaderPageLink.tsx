import type { ReactNode } from 'react';
import { Link, matchPath, useLocation, useNavigate } from 'react-router';
import { isPlainClick } from '../ui/isPlainClick';
import { useAtlasSearch } from './atlasSearch';
import { useCameFrom } from './cameFrom';
import type { WayBack } from './wayBack';

interface HeaderPageLinkProps {
  /** The page it opens. */
  to: string;
  /** That page's own paths, if more than `to` (its tabs). */
  tabs?: readonly string[];
  /** The pages below it, where the link is marked too. */
  below?: string;
  /** Where the player came from (`useHeaderWayBack`, asked once for all the links). */
  back: WayBack | undefined;
  className?: string;
  /** Its name, where it isn't all of the link's text. */
  label?: string;
  children: ReactNode;
}

/**
 * A page's link in the header (ADR 0058), with a bar under it on that page and those below
 * it. Pressed again there it leads back to where the player came from, by the browser's Back so
 * that page is as they left it, else to the atlas. From a page below it leads to the first page
 * as any link, so the next press leads on out.
 */
function HeaderPageLink({
  to,
  tabs = [to],
  below,
  back,
  className = '',
  label,
  children,
}: HeaderPageLinkProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const from = useCameFrom();
  const atlasSearch = useAtlasSearch();
  const isTab = (path: string) => tabs.some((tab) => matchPath(tab, path));
  const isBelow = (path: string) => below !== undefined && matchPath(below, path) !== null;

  let target: { pathname: string; search?: string } = { pathname: to };
  let goesBack = false;
  let description: string | undefined;
  if (isTab(pathname)) {
    // Out of this part of the site: a page below it isn't where the player was before.
    goesBack = back !== undefined && !isTab(back.from.pathname) && !isBelow(back.from.pathname);
    target = goesBack ? back!.from : { pathname: '/', search: atlasSearch };
    description = goesBack ? back!.label : 'Back to the atlas';
  } else if (isBelow(pathname) && from && isTab(from.pathname)) {
    // Opened from the first page: back to it, so where that was opened from stays known.
    goesBack = true;
    target = from;
  }
  const current = isTab(pathname) || isBelow(pathname);

  return (
    <Link
      to={{ pathname: target.pathname, search: target.search }}
      className={`header-link ${className}`.trimEnd()}
      aria-current={current ? 'page' : undefined}
      aria-label={label}
      aria-description={description}
      onClick={(event) => {
        if (!goesBack || !isPlainClick(event)) return;
        event.preventDefault();
        navigate(-1);
      }}
    >
      {children}
    </Link>
  );
}

export default HeaderPageLink;
