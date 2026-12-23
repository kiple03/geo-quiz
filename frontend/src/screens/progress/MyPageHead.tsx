import type { Ref } from 'react';
import { NavLink } from 'react-router';
import './MyPageHead.css';

/**
 * The top of the player's pages (ADR 0059), the same on both tabs: the name and the tabs, which
 * are pages of their own (`/me` and `/scores`). Going from one to the other replaces the history
 * entry, so Back leaves the page.
 */
function MyPageHead({ headingRef }: { headingRef?: Ref<HTMLHeadingElement> }) {
  return (
    <header className="my-page-head">
      <h1 ref={headingRef} tabIndex={-1}>
        Discoveries
      </h1>
      <nav className="my-page-tabs" aria-label="Your discoveries">
        <NavLink to="/me" replace>
          Globe
        </NavLink>
        <NavLink to="/scores" replace end>
          Scores
        </NavLink>
      </nav>
    </header>
  );
}

export default MyPageHead;
