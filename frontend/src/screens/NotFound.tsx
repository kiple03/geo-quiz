import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { useAtlasSearch } from '../app/atlasSearch';
import DegreeFrame from '../ui/DegreeFrame';
import { Edge } from './motifs/Edge';
import './NotFound.css';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';

interface NotFoundProps {
  /** What isn't there; by default, the page at the current path. */
  children?: ReactNode;
}

/**
 * A page that doesn't exist (ADR 0018, "A motif per page"): off the map, where the
 * charted land runs out, with the way back to the atlas.
 */
function NotFound({ children }: NotFoundProps) {
  const { pathname } = useLocation();
  const search = useAtlasSearch();
  return (
    <section className="not-found">
      <PageTitle title={pageTitle('Off the map')} />
      <h1>Off the map</h1>
      <p className="not-found-where note">
        {children ?? (
          <>
            There is no page at <span className="not-found-path">{pathname}</span>.
          </>
        )}
      </p>
      <DegreeFrame className="not-found-plate">
        <Edge />
      </DegreeFrame>
      <Link to={{ pathname: '/', search }} className="button not-found-back">
        <span aria-hidden="true">←&nbsp;</span>Back to the atlas
      </Link>
    </section>
  );
}

export default NotFound;
