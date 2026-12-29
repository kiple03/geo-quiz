import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router';
import BackLine from '../../app/BackLine';
import { useGameData } from '../../data/gameDataContext';
import { journeyBestFor, type JourneyLength } from '../../data/overlandResults';
import { warmPaper } from '../../map/paper/paperPress';
import ChipPicker from '../../ui/ChipPicker';
import Glide from '../../ui/Glide';
import { isPlainClick } from '../../ui/isPlainClick';
import PageTitle from '../../ui/PageTitle';
import { pageTitle } from '../../ui/titles';
import { formatFillClock } from '../fill/fillSettings';
import RegionGlobe from '../start/RegionGlobe';
import '../start/StartScreen.css';
import { countOf } from './journey';
import { journeySlot } from './keptJourney';
import {
  countriesText,
  extraText,
  LENGTH_LABELS,
  LENGTH_OPTIONS,
  lengthFrom,
  OVERLAND_ID,
  OVERLAND_TITLE,
  overlandSearchFor,
  overlandTitleParts,
} from './overlandGames';
import { BETWEEN, bordersOf, fitsBorders } from './routes';
import { useOverlandBests } from './useOverlandBests';
import { useWaitingJourney } from './useWaitingJourney';
import './overland.css';

const NO_REGIONS: readonly string[] = [];

/**
 * Overland's start screen (ADR 0080), `/games/overland`: the sheet and the globe, the length, the
 * best, and a journey left unfinished.
 */
function OverlandStartScreen() {
  useEffect(warmPaper, []);
  // Asked for already, so the journey starts at once.
  const data = useGameData(['world']);
  const [searchParams, setSearchParams] = useSearchParams();
  const length = lengthFrom(searchParams);
  const kept = useWaitingJourney()?.round;
  // One that can't be gone on with any more isn't offered.
  const fits =
    data.status !== 'ready' || !kept || fitsBorders(bordersOf(data.data.countries), kept);
  const waiting = fits ? kept : undefined;
  const nameOf = (id: string) =>
    (data.status === 'ready' && data.data.countriesById.get(id)?.name) || '…';
  const goOn = waiting?.length === length ? waiting : undefined;
  const dropped = goOn ? undefined : waiting;
  const { bests } = useOverlandBests();
  const best = bests && journeyBestFor(bests, length);
  const play = { pathname: `/play/${OVERLAND_ID}`, search: overlandSearchFor(length) };
  const [least, most] = BETWEEN[length];

  return (
    <section className="start-screen start-screen--globe tint-sand">
      <PageTitle title={pageTitle(...overlandTitleParts(length))} />
      <div className="start-sheet">
        <RegionGlobe regions={NO_REGIONS} marks="countries" />
        <div className="start-body">
          <div className="start-head">
            <BackLine />
            <h1 className="start-title">
              <span className="start-tint" aria-hidden="true" />
              {OVERLAND_TITLE}
            </h1>
            <div className="start-description note">
              <p>
                Travel by land from the first country to the second. Name each country on the way,
                in order.
              </p>
            </div>
          </div>
          <div className="start-choices">
            <ChipPicker
              legend="Journey"
              name="length"
              options={LENGTH_OPTIONS}
              checked={length}
              onChoose={(value) =>
                setSearchParams(overlandSearchFor(value as JourneyLength), { replace: true })
              }
            />
            <p className="note overland-between">
              {least} to {most} countries on the way
            </p>
          </div>
          <Glide>
            {goOn && (
              <div className="start-waiting">
                <p className="note">
                  Your journey from {nameOf(goOn.from)} to {nameOf(goOn.to)} is waiting, with{' '}
                  {countriesText(countOf(goOn))} named.
                </p>
              </div>
            )}
          </Glide>
          <div className="start-foot">
            {bests !== null && (
              <p className="start-best note" aria-live="polite">
                {best ? (
                  <>
                    Your best here:{' '}
                    <span className="figure">
                      {extraText(best.extra)}, {formatFillClock(best.durationMs)}
                    </span>
                  </>
                ) : (
                  'No journey made with this length yet.'
                )}
              </p>
            )}
            {goOn ? (
              <div className="start-actions">
                <Link className="button button--map" to={play}>
                  Go on with the journey
                </Link>
                <Link
                  className="start-new"
                  to={play}
                  onClick={(event) => {
                    if (isPlainClick(event)) journeySlot.drop();
                  }}
                >
                  Start a new journey
                </Link>
              </div>
            ) : (
              <Link className="button button--map" to={play}>
                Set off
              </Link>
            )}
            {dropped && (
              <p className="start-dropped note">
                Setting off drops your waiting journey:{' '}
                {LENGTH_LABELS[dropped.length].toLowerCase()}, {nameOf(dropped.from)} to{' '}
                {nameOf(dropped.to)}.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default OverlandStartScreen;
