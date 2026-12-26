import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import type { Voyage } from '../../data/voyage';
import Countdown from '../voyage/Countdown';
import '../voyage/Journey.css';
import { missedEdges } from '../voyage/missedEdges';
import Storm, { Falling } from '../voyage/storm/Storm';
import Traveller from '../voyage/Traveller';
import './VoyageStrip.css';

/** It never shows more of the painting than this, in the painting's px. */
const SHOWN = 5800;
/** The bare paper after the last country, before the round. */
const PAPER = 600;
/** The paper's rough edge wavers this far to each side. */
const EDGE_HALF = 300;

const px = (properties: Record<string, number>) => properties as CSSProperties;

/**
 * The way into the Daily voyage (ADR 0067): a painting in a frame of its own, after the title
 * card. Before the round it ends in bare paper, with nothing of today's country; after it,
 * in that country, with the score and the time until the next one. All of it is one link; the
 * round is started on the voyage's own page. Null: the voyage isn't here (yet), and it is
 * bare paper.
 */
function VoyageStrip({ voyage }: { voyage: Voyage | null }) {
  const arrival = voyage?.arrival;
  return (
    <div className="home-voyage">
      <Link
        to="/voyage"
        className={`voyage-strip day-colours${arrival ? ' voyage-strip--done' : ''}`}
      >
        <span className="voyage-strip-picture" aria-hidden="true">
          {voyage && <Painting voyage={voyage} />}
          {voyage?.danger && !arrival && <Falling kind={voyage.danger.kind} on="painting" />}
        </span>
        <span className="voyage-strip-foot">
          <span className="lettering">Daily voyage</span>{' '}
          {arrival ? (
            <>
              <b className="figure">{arrival.score}/10</b>{' '}
              <Countdown until={arrival.nextAt} short />
            </>
          ) : (
            <>
              {voyage !== null && voyage.streak > 0 && (
                <span>
                  <b className="figure">{voyage.streak}</b> {voyage.streak === 1 ? 'day' : 'days'}
                </span>
              )}
              <span className="voyage-strip-arrow" aria-hidden="true">
                →
              </span>
            </>
          )}
        </span>
      </Link>
    </div>
  );
}

/** The right end of the journey, in the same pieces as on the voyage's page. */
function Painting({ voyage }: { voyage: Voyage }) {
  const { days, edge, arrival, ride } = voyage;
  const { boat, ship } = arrival ?? voyage;
  const danger = arrival ? null : voyage.danger;
  const end = arrival ? arrival.end : edge + PAPER;
  const inSight = ({ from, width }: { from: number; width: number }) => from + width > end - SHOWN;
  const piece = (picture: { url: string; from: number; width: number }, className = '') => (
    <img
      key={picture.url}
      className={`journey-piece ${className}`}
      src={picture.url}
      alt=""
      decoding="async"
      style={px({ '--from': picture.from, '--width': picture.width })}
    />
  );
  return (
    <span className="voyage-strip-painting" style={px({ '--width': end })}>
      {days.map(({ picture }) => inSight(picture) && piece(picture))}
      {arrival && piece(arrival.day.picture)}
      {days.map(
        (day, i) =>
          day.missed && day.ink && inSight(day.ink) && piece(day.ink, missedEdges(days, i)),
      )}
      {!arrival && !danger && (
        <>
          <span className="journey-cover" style={px({ '--from': edge - EDGE_HALF })}>
            <span className="journey-paper" />
          </span>
          <span className="voyage-strip-unknown">?</span>
        </>
      )}
      {ship !== null && <Traveller ride="boat" at={ship} part="ship" />}
      <Traveller ride={ride} at={boat} />
      {danger && <Storm voyage={voyage} danger={danger} />}
    </span>
  );
}

export default VoyageStrip;
