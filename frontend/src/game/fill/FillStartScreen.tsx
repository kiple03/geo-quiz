import { useEffect, type MouseEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useAuth } from '../../auth/authContext';
import { fillBestFor } from '../../data/fillResults';
import { useGameData } from '../../data/gameDataContext';
import { warmPaper } from '../../map/paper/paperPress';
import ChipPicker from '../../ui/ChipPicker';
import Glide from '../../ui/Glide';
import PageTitle from '../../ui/PageTitle';
import { pageTitle } from '../../ui/titles';
import { findRegionByName, REGIONS } from '../regions';
import { roundSearchFor } from '../settings';
import RegionGlobe from '../start/RegionGlobe';
import '../start/StartScreen.css';
import './FillScreen.css';
import { playingMs, type FillGame } from './fillGame';
import {
  fillAreaLabel,
  fillScoreText,
  fillSearchFor,
  fillSettingsFromSearch,
  fillTitleParts,
  FILL_DESCRIPTIONS,
  FILL_ID,
  FILL_TITLE,
  formatFillClock,
  sameSettings,
} from './fillSettings';
import { dropKeptFill, waitingFill } from './keptGame';
import { useFillBests } from './useFillBests';

type MapChoice = keyof typeof FILL_DESCRIPTIONS;

/**
 * Fill the map's start screen (ADR 0044), `/games/fill-the-map`: the lilac sheet and the
 * globe, one row of chips ("Map": Normal / Hard), the region read-only with "Change", the
 * best, and "Start the map". A game left with these settings is offered to go on with.
 */
function FillStartScreen() {
  useEffect(warmPaper, []);
  const [searchParams, setSearchParams] = useSearchParams();
  const settings = fillSettingsFromSearch(searchParams);
  const { state: auth } = useAuth();
  const player = auth.status === 'user' ? auth.user.username : undefined;
  const waiting = auth.status === 'loading' ? undefined : waitingFill(player);
  const goOn = waiting && sameSettings(waiting, settings) ? waiting : undefined;
  const dropped = waiting && !goOn ? waiting : undefined;

  const regions = settings.region ? [settings.region] : [];
  const atlas = { pathname: '/', search: roundSearchFor({ regions }) };
  const play = { pathname: `/play/${FILL_ID}`, search: fillSearchFor(settings) };
  const choice: MapChoice = settings.hard ? 'hard' : 'normal';
  // The best for exactly these settings, logged in only.
  const { bests } = useFillBests();
  const best = bests && fillBestFor(bests, settings.region, settings.hard);

  return (
    <section className="start-screen start-screen--globe tint-lilac">
      <PageTitle title={pageTitle(...fillTitleParts(settings))} />
      <div className="start-sheet">
        <RegionGlobe regions={regions} marks="countries" />
        <div className="start-body">
          <div className="start-head">
            <Link className="start-back" to={atlas}>
              Back to the atlas
            </Link>
            <h1 className="start-title">
              <span className="start-tint" aria-hidden="true" />
              {FILL_TITLE}
            </h1>
            <div className="start-description note">
              <p>{FILL_DESCRIPTIONS[choice]}</p>
              {Object.values(FILL_DESCRIPTIONS).map((text) => (
                <span key={text} data-text={text} aria-hidden="true" />
              ))}
            </div>
          </div>
          <div className="start-choices">
            <ChipPicker
              legend="Map"
              name="map"
              options={[
                { value: 'normal', label: 'Normal' },
                { value: 'hard', label: 'Hard' },
              ]}
              checked={choice}
              onChoose={(value) =>
                setSearchParams(fillSearchFor({ ...settings, hard: value === 'hard' }), {
                  replace: true,
                })
              }
            />
            <div className="start-only">
              <p className="chip-picker-legend">Region</p>
              <p className="note">
                {settings.region
                  ? (findRegionByName(settings.region)?.label ?? settings.region)
                  : 'Whole world'}
                {' · '}
                <Link to={atlas}>
                  Change <span className="visually-hidden">the region</span>
                </Link>
              </p>
            </div>
          </div>
          <Glide>{goOn && <WaitingNote game={goOn} />}</Glide>
          <div className="start-foot fill-start-foot">
            {bests !== null && (
              <p className="start-best note" aria-live="polite">
                {best ? (
                  <>
                    Your best here: <span className="figure">{fillScoreText(best.best)}</span>
                  </>
                ) : (
                  'No map played with these settings yet.'
                )}
              </p>
            )}
            {goOn ? (
              <div className="start-actions">
                <Link className="button button--map" to={play}>
                  Go on with the map
                </Link>
                <Link
                  className="start-new"
                  to={play}
                  onClick={(event) => {
                    if (isPlainClick(event)) dropKeptFill();
                  }}
                >
                  Start a new map
                </Link>
              </div>
            ) : (
              <Link className="button button--map" to={play}>
                Start the map
              </Link>
            )}
            {dropped && (
              <p className="start-dropped note">
                Starting drops your waiting map: {fillAreaLabel(dropped)}, {dropped.found.length} of{' '}
                {dropped.total}.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

const isPlainClick = (event: MouseEvent) =>
  event.button === 0 &&
  !event.defaultPrevented &&
  !(event.metaKey || event.altKey || event.ctrlKey || event.shiftKey);

/** "Your map is waiting: 89 of 197 countries, 6:41.", and a bar in the region colours. */
function WaitingNote({ game }: { game: FillGame }) {
  const data = useGameData();
  const byId = data.status === 'ready' ? data.data.countriesById : undefined;
  const segments = REGIONS.map((region) => ({
    region,
    found: game.found.filter((f) => byId?.get(f.id)?.region === region.name).length,
  }));
  return (
    <div className="start-waiting">
      <p className="note">
        Your map is waiting: <span className="figure">{game.found.length}</span> of{' '}
        <span className="figure">{game.total}</span> countries,{' '}
        <span className="figure">{formatFillClock(playingMs(game, 0))}</span>.
      </p>
      <span className="fill-waiting-bar" aria-hidden="true">
        {segments.map(({ region, found }) => (
          <span
            key={region.name}
            className={`fill-region--${region.tint}`}
            style={{ width: `${(100 * found) / Math.max(game.total, 1)}%` }}
          />
        ))}
      </span>
    </div>
  );
}

export default FillStartScreen;
