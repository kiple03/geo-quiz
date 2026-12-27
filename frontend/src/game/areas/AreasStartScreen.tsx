import { useEffect, type MouseEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import BackLine from '../../app/BackLine';
import { areaBestFor } from '../../data/areaResults';
import { warmPaper } from '../../map/paper/paperPress';
import ChipPicker from '../../ui/ChipPicker';
import Glide from '../../ui/Glide';
import PageTitle from '../../ui/PageTitle';
import ScaleBar from '../../ui/ScaleBar';
import { pageTitle } from '../../ui/titles';
import { playingMs } from '../fill/fillGame';
import { fillAreaLabel, formatFillClock, sameSettings } from '../fill/fillSettings';
import { dropKeptFill } from '../fill/keptGame';
import { useWaitingFill } from '../fill/useWaitingFill';
import { findGameMode } from '../modes/registry';
import { clearPendingRound, sameSettings as sameRound } from '../pendingRound';
import { roundTitleParts } from '../roundTitle';
import '../start/StartScreen.css';
import { roundProgress, useWaitingRound } from '../useWaitingRound';
import AreaCountryPicker from './AreaCountryPicker';
import './AreasStartScreen.css';
import {
  areaRoundConfig,
  areaSearchFor,
  areaSettingsFromSearch,
  AREAS_ID,
  AREAS_TITLE,
  AREA_GAMES,
  AREA_WORDS,
  type AreaGame,
  type AreaSettings,
} from './areaGames';
import { findModeFor } from './findMode';
import FoldedMap from './FoldedMap';
import { useAreaBests } from './useAreaBests';

/**
 * The start page of "States and counties" (ADR 0069), `/games/states-and-counties`, like the
 * other games': the country, the game, the best for them and the start button, with the country's
 * folded map where the others have a globe. A round or map left with these settings is offered
 * to go on with (ADR 0029).
 */
function AreasStartScreen() {
  useEffect(warmPaper, []);
  const [searchParams, setSearchParams] = useSearchParams();
  const settings = areaSettingsFromSearch(searchParams);
  const { country, game } = settings;
  const choose = (next: Partial<AreaSettings>) =>
    setSearchParams(areaSearchFor({ ...settings, ...next }), { replace: true });
  const { bests } = useAreaBests();
  const best = bests && areaBestFor(bests, country, game)?.best;
  const waiting = useWaiting(settings);

  const play = { pathname: `/play/${AREAS_ID}`, search: areaSearchFor(settings) };
  const what = game === 'fill' ? 'map' : 'round';
  const gameLabel = AREA_GAMES.find(({ value }) => value === game)!.label;
  return (
    <section className="start-screen start-screen--areas tint-sky">
      <PageTitle title={pageTitle(AREAS_TITLE, gameLabel, AREA_WORDS[country].label)} />
      <div className="start-sheet">
        <div className="start-body">
          <div className="start-head">
            <BackLine />
            <h1 className="start-title">
              <span className="start-tint" aria-hidden="true" />
              {AREAS_TITLE}
            </h1>
          </div>
          <div className="start-choices">
            <AreaCountryPicker
              legend="Country"
              country={country}
              onChoose={(value) => choose({ country: value })}
            />
            <ChipPicker
              legend="Game"
              name="game"
              options={AREA_GAMES}
              checked={game}
              onChoose={(value) => choose({ game: value as AreaGame })}
            />
          </div>
          <div className="start-map">
            <FoldedMap key={country} country={country} className={`start-map--${country}`} />
          </div>
          <Glide>{waiting.note}</Glide>
          <div className="start-foot">
            {bests !== null && (
              <p className="start-best note" aria-live="polite">
                {best ? (
                  <>
                    Your best here:{' '}
                    <span className="figure">
                      {best.score} of {best.total}
                    </span>
                  </>
                ) : (
                  `No ${what} played with these settings yet.`
                )}
              </p>
            )}
            {waiting.drop ? (
              <div className="start-actions">
                <Link className="button button--map" to={play}>
                  Go on with the {what}
                </Link>
                <Link
                  className="start-new"
                  to={play}
                  onClick={(event) => {
                    if (isPlainClick(event)) waiting.drop?.();
                  }}
                >
                  Start a new {what}
                </Link>
              </div>
            ) : (
              <Link className="button button--map" to={play}>
                Start the {what}
              </Link>
            )}
            {waiting.dropped && <p className="start-dropped note">{waiting.dropped}</p>}
          </div>
        </div>
      </div>
    </section>
  );
}

/** What waits: gone on with here (`note`, `drop`), or dropped by starting (`dropped`). */
function useWaiting({ country, game }: AreaSettings) {
  const map = useWaitingFill();
  const round = useWaitingRound();
  if (game === 'fill') {
    if (!map) return {};
    if (!sameSettings(map, { region: null, hard: false, country })) {
      return {
        dropped: `Starting drops your waiting map: ${fillAreaLabel(map)}, ${map.found.length} of ${map.total}.`,
      };
    }
    return {
      note: (
        <div className="start-waiting">
          <p className="note">
            Your map is waiting: <span className="figure">{map.found.length}</span> of{' '}
            <span className="figure">{map.total}</span> {AREA_WORDS[country].many},{' '}
            <span className="figure">{formatFillClock(playingMs(map, 0))}</span>.
          </p>
        </div>
      ),
      drop: dropKeptFill,
    };
  }
  if (!round) return {};
  const { question, total, right, segments } = roundProgress(round);
  const { config } = round.state;
  if (!sameRound(config, areaRoundConfig(country))) {
    const mode = findGameMode(config.modeId) ?? findModeFor(config.modeId);
    const title = mode ? roundTitleParts(mode, config).join(' · ') : config.modeId;
    return { dropped: `Starting drops your waiting round: ${title}, question ${question}.` };
  }
  return {
    note: (
      <div className="start-waiting">
        <p className="note">
          Your round is waiting at question <span className="figure">{question}</span> of{' '}
          <span className="figure">{total}</span>, <span className="figure">{right}</span> right.
        </p>
        <ScaleBar className="start-waiting-bar" segments={segments} />
      </div>
    ),
    drop: () => clearPendingRound(round.roundId),
  };
}

const isPlainClick = (event: MouseEvent) =>
  event.button === 0 &&
  !event.defaultPrevented &&
  !(event.metaKey || event.altKey || event.ctrlKey || event.shiftKey);

export default AreasStartScreen;
