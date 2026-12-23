import type { Ref } from 'react';
import type { RoundTotals } from '../../data/rounds';
import { Island } from '../../ui/Island';
import '../ScoresScreen.css';
import './PlayerHead.css';

const longDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });

interface PlayerHeadProps {
  username: string;
  /** When they registered, epoch milliseconds; null while it loads or if it can't be had. */
  since: number | null;
  /** Null while they load or if they can't be had. */
  totals: RoundTotals | null;
  /** The name's level: the page's own heading on a player's page. */
  heading?: 'h1' | 'h2';
  headingRef?: Ref<HTMLHeadingElement>;
}

/** Who a page is about: island, name, since when, and the totals. */
function PlayerHead({
  username,
  since,
  totals,
  heading: Heading = 'h2',
  headingRef,
}: PlayerHeadProps) {
  return (
    <div className="player-head">
      <Island name={username} className="player-head-island" />
      <div className="player-head-who">
        <Heading ref={headingRef} tabIndex={headingRef ? -1 : undefined}>
          {username}
        </Heading>
        {/* Its line is kept while the date loads. */}
        <p className="note">
          {since === null ? '\u00a0' : `On the map since ${longDate.format(since)}`}
        </p>
      </div>
      {totals && (
        <dl className="scores-totals">
          <div>
            <dt>{totals.rounds === 1 ? 'round played' : 'rounds played'}</dt>
            <dd className="figure">{totals.rounds}</dd>
          </div>
          <div>
            <dt>{totals.perfect === 1 ? 'perfect round' : 'perfect rounds'}</dt>
            <dd className="figure">{totals.perfect}</dd>
          </div>
        </dl>
      )}
    </div>
  );
}

export default PlayerHead;
