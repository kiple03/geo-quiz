import { useRef, type CSSProperties } from 'react';
import { Link } from 'react-router';
import type { Voyage } from '../../data/voyage';
import { useBoxSize } from '../../ui/useBoxSize';
import Countdown from '../voyage/Countdown';
import '../voyage/Journey.css';
import DaysInARow from '../voyage/lantern/DaysInARow';
import Lantern from '../voyage/lantern/Lantern';
import { lanternMood, lanternPictures } from '../voyage/lantern/mood';
import { beforeOf, missedEdges, underInk } from '../voyage/missedEdges';
import mistUrl from '../voyage/mist.webp';
import { usePicturesReady } from '../voyage/picturesReady';
import Crew, { LeftBehind } from '../voyage/rides/Crew';
import { ridePictures } from '../voyage/rides/rides';
import { joinsToday, restingAt } from '../voyage/rides/trip';
import { dangerPictures } from '../voyage/storm/dangers';
import Storm, { Falling } from '../voyage/storm/Storm';
import './VoyageStrip.css';

/** So much of the mist after the last country. */
const MIST = 900;
/** Less of it once there: the country is what is seen. */
const ARRIVED = 400;
/** And of what hides behind a Sunday's danger. */
const DANGER = 600;

const px = (properties: Record<string, number>) => properties as CSSProperties;

/**
 * The way into the Daily voyage (ADR 0067): a painting in a frame of its own, after the title
 * card. Before the round it ends in mist, with nothing of today's country; after it, in
 * that country, with the score and the time until the next one. The lantern over it burns for the
 * days in a row (ADR 0088). All of it is one link; the round is started on the voyage's own page. Null: the voyage isn't here (yet), and it is
 * bare paper.
 */
function VoyageStrip({ voyage }: { voyage: Voyage | null }) {
  const arrival = voyage?.arrival;
  const pictureRef = useRef<HTMLSpanElement>(null);
  const size = useBoxSize(pictureRef);
  // How much of the painting it shows, in the painting's px (jsdom: all of it).
  const shown = size?.height ? (size.width / size.height) * 800 : Infinity;
  return (
    <div className="home-voyage">
      <Link
        to="/voyage"
        className={`voyage-strip ${arrival ? 'voyage-strip--done' : 'day-colours'}`}
      >
        <span ref={pictureRef} className="voyage-strip-picture" aria-hidden="true">
          {voyage && size && <Painting voyage={voyage} shown={shown} />}
        </span>
        <span className="voyage-strip-foot">
          <span className="lettering">Daily voyage</span>{' '}
          {arrival ? (
            <>
              <b className="figure">{arrival.score}/10</b>{' '}
              <Countdown until={arrival.nextAt} short />
            </>
          ) : (
            <span className="voyage-strip-arrow" aria-hidden="true">
              →
            </span>
          )}
        </span>{' '}
        {voyage && <Streak voyage={voyage} />}
      </Link>
    </div>
  );
}

/** The lantern on the painting's frame, and how many days in a row it has burned. */
function Streak({ voyage }: { voyage: Voyage }) {
  const { arrival } = voyage;
  const mood = lanternMood(voyage, arrival !== null);
  const ready = usePicturesReady(lanternPictures(mood));
  return (
    <span
      className={`voyage-strip-streak day-colours${ready ? '' : ' voyage-strip-streak--waiting'}`}
    >
      <Lantern mood={mood} />{' '}
      <span className="voyage-strip-slip">
        <DaysInARow days={(arrival ?? voyage).streak} />
      </span>
    </span>
  );
}

/** The right end of the journey, in the same pieces as on the voyage's page. */
function Painting({ voyage, shown }: { voyage: Voyage; shown: number }) {
  const { days, arrival, left } = voyage;
  const inkBefore = voyage.beforeInk !== null;
  const { mist } = arrival ?? voyage;
  const danger = arrival ? null : voyage.danger;
  const way = arrival?.way ?? (joinsToday(voyage) ? [] : restingAt(voyage.rest));
  const end = mist + (arrival ? ARRIVED : danger ? DANGER : MIST);
  const inSight = ({ from, width }: { from: number; width: number }) => from + width > end - shown;
  const pictures = [
    ...beforeOf(voyage),
    ...days.filter((_, i) => !underInk(days, i, inkBefore)).map(({ picture }) => picture),
    ...(arrival ? [arrival.day.picture] : []),
  ].filter(inSight);
  const veils = [...days, ...(arrival ? [arrival.day] : [])]
    .flatMap(({ veil }) => veil ?? [])
    .filter(inSight);
  const inks = days.flatMap((day, i) =>
    day.missed && day.ink && inSight(day.ink)
      ? [[day.ink, missedEdges(days, i, inkBefore)] as const]
      : [],
  );
  const ready = usePicturesReady([
    ...[...pictures, ...veils].map(({ url }) => url),
    ...inks.map(([{ url }]) => url),
    ...ridePictures([...way, ...left]),
    ...(danger ? dangerPictures(danger) : [mistUrl]),
  ]);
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
    <span className={`voyage-strip-whole${ready ? '' : ' voyage-strip-whole--waiting'}`}>
      <span className="voyage-strip-painting" style={px({ '--width': end })}>
        {pictures.map((picture) => piece(picture))}
        {inks.map(([picture, edges]) => piece(picture, edges))}
        <LeftBehind stops={left} />
        {way.length > 0 && <Crew way={way} arrived={arrival !== null} />}
        {veils.map((veil) => piece(veil, 'journey-veil'))}
        {danger ? (
          <Storm voyage={voyage} danger={danger} way={way} resting />
        ) : (
          <img className="journey-mist" src={mistUrl} alt="" style={px({ '--from': mist })} />
        )}
      </span>
      {danger && <Falling kind={danger.kind} on="painting" />}
    </span>
  );
}

export default VoyageStrip;
