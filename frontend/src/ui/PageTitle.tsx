import { useEffect } from 'react';
import { HOME_TITLE } from './titles';

interface Entry {
  title: string;
  over: boolean;
}

/** The titles on screen, in the order they were set. */
const entries: Entry[] = [];

function show() {
  const over = entries.findLast((entry) => entry.over);
  document.title = (over ?? entries.at(-1))?.title ?? HOME_TITLE;
}

interface PageTitleProps {
  /** The whole title, usually from `pageTitle()`. */
  title: string;
  /**
   * Shown instead of the page's own title while it is on screen, e.g. a round's results
   * over its game page. Order alone isn't enough: a page title that changes is set
   * again, and would then come after the results'.
   */
  over?: boolean;
}

/**
 * Sets the browser tab's title while the component is on screen (ADR 0031). Put one in
 * each screen, beside its heading; the last one set wins, an `over` one before any other.
 * When none is left, the home page's title shows.
 */
function PageTitle({ title, over = false }: PageTitleProps) {
  useEffect(() => {
    const entry: Entry = { title, over };
    entries.push(entry);
    show();
    return () => {
      entries.splice(entries.indexOf(entry), 1);
      show();
    };
  }, [title, over]);
  return null;
}

export default PageTitle;
