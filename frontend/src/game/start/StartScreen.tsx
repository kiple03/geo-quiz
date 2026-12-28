import { useEffect, type MouseEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import BackLine from '../../app/BackLine';
import type { AnswerMethod } from '../engine/types';
import { bestFor } from '../../data/rounds';
import { warmPaper } from '../../map/paper/paperPress';
import { AREA_WORDS, areaOfMode } from '../areas/areaGames';
import { findModeFor } from '../areas/findMode';
import { roundsGameOf } from '../games';
import { findGameMode } from '../modes/registry';
import { defaultAnswerMethod, isRanked, roundConfigFromSearch, roundSearchFor } from '../settings';
import { usePlayerBests } from '../usePlayerBests';
import { clearPendingRound, sameSettings } from '../pendingRound';
import { roundProgress, useWaitingRound } from '../useWaitingRound';
import ScaleBar from '../../ui/ScaleBar';
import NotFound from '../../screens/NotFound';
import PageTitle from '../../ui/PageTitle';
import { pageTitle } from '../../ui/titles';
import { roundTitleParts } from '../roundTitle';
import { SPEEDRUN_CHOICES, useSpeedrun, type SpeedrunChoice } from '../../settings/speedrun';
import { formatScoreAndTime } from '../../screens/format';
import { regionsLabel } from '../regions';
import ChipPicker from '../../ui/ChipPicker';
import Glide from '../../ui/Glide';
import { useNarrow } from '../../ui/useNarrow';
import AnswerChoice from './AnswerChoice';
import CountriesChoice from './CountriesChoice';
import RegionPicker from '../RegionPicker';
import RegionGlobe from './RegionGlobe';
import Specimen from './Specimen';
import './StartScreen.css';

const SPEEDRUN_LABELS: Record<SpeedrunChoice, string> = {
  off: 'Wait for Next',
  on: 'Go on by itself',
};

/**
 * A game's start screen (ADR 0018, Screens; ADR 0024), `/games/:modeId`: what the game
 * is, the region (ADR 0051), the choices (the question for a tile with two directions, the answer method,
 * countries only or territories too: ADR 0027), the
 * speedrun setting, the player's best for exactly these settings and the start button. Every choice but
 * speedrun is in the URL, like the round's own settings (ADR 0006), and the start button passes them on to
 * `/play/:modeId`. A round the player left with these settings is offered to go on
 * with; with other settings, the screen says starting drops it (ADR 0029).
 */
function StartScreen() {
  useEffect(warmPaper, []);
  const { modeId } = useParams();
  const mode = findGameMode(modeId);
  const game = roundsGameOf(modeId);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const bests = usePlayerBests();
  const waiting = useWaitingRound();
  const speedrun = useSpeedrun();
  // A phone has no room for the sample question: it would push the start button far down.
  const narrow = useNarrow();

  if (!mode || !game) {
    return (
      <NotFound>
        There is no game called <span className="not-found-path">“{modeId}”</span>.
      </NotFound>
    );
  }

  const { answerMethod, regions, territories } = roundConfigFromSearch(mode.id, searchParams);
  const settings = { modeId: mode.id, answerMethod, regions, territories };
  const search = roundSearchFor(settings);

  // The other direction keeps the answer method when it offers it, as on the
  // leaderboard: typing capitals goes on to typing "Whose capital?".
  const chooseQuestion = (id: string) => {
    const offered = findGameMode(id)?.answerMethods.includes(answerMethod);
    const method = offered ? answerMethod : defaultAnswerMethod(id);
    navigate(
      {
        pathname: `/games/${id}`,
        search: roundSearchFor({ modeId: id, answerMethod: method, regions, territories }),
      },
      { replace: true },
    );
  };
  const chooseMethod = (method: AnswerMethod) =>
    setSearchParams(roundSearchFor({ ...settings, answerMethod: method }), { replace: true });
  const chooseTerritories = (on: boolean) =>
    setSearchParams(roundSearchFor({ ...settings, territories: on }), { replace: true });
  const chooseRegions = (chosen: string[]) =>
    setSearchParams(roundSearchFor({ ...settings, regions: chosen }), { replace: true });

  const best = bests && bestFor(bests, settings);
  const play = { pathname: `/play/${mode.id}`, search };
  const goOn = waiting && sameSettings(waiting.state.config, settings) ? waiting : undefined;
  const dropped = waiting && !goOn ? waiting : undefined;
  const description = mode.descriptions[answerMethod];

  const choices = (
    <div className="start-choices">
      {game.modes.length > 1 && (
        <ChipPicker
          legend="Question"
          name="question"
          options={game.modes.map(({ id, title }) => ({ value: id, label: title }))}
          checked={mode.id}
          onChoose={chooseQuestion}
        />
      )}
      <AnswerChoice mode={mode} answerMethod={answerMethod} onChoose={chooseMethod} />
      <CountriesChoice
        named={game.namesTerritories !== false}
        mode={mode}
        regions={regions}
        territories={territories}
        onChoose={chooseTerritories}
      />
      {/* The settings page's speedrun, offered where a round starts (ADR 0037): a setting of
          this browser, so not in the URL. */}
      <ChipPicker
        legend="After a right answer"
        name="speedrun"
        options={SPEEDRUN_CHOICES.map((value) => ({ value, label: SPEEDRUN_LABELS[value] }))}
        checked={speedrun.choice}
        onChoose={(value) => speedrun.setChoice(value as SpeedrunChoice)}
      />
    </div>
  );

  const foot = (
    <div className="start-foot">
      {bests !== null && (
        <p className="start-best note" aria-live="polite">
          {best ? (
            <>
              Your best here: <span className="figure">{formatScoreAndTime(best.best)}</span>
            </>
          ) : (
            'No round played with these settings yet.'
          )}
        </p>
      )}
      {goOn ? (
        <div className="start-actions">
          <Link className="button button--map" to={play}>
            Go on with the round
          </Link>
          {/* Drops the waiting round first, so the play page starts a new one; not when
              it opens in another tab, which leaves this one on this screen. */}
          <Link
            className="start-new"
            to={play}
            onClick={(event) => {
              if (isPlainClick(event)) clearPendingRound(goOn.roundId);
            }}
          >
            Start a new round
          </Link>
        </div>
      ) : (
        <Link className="button button--map" to={play}>
          Start the round
        </Link>
      )}
      {dropped && <DroppedNote round={dropped.state.config} question={dropped.state.current + 1} />}
      {/* Only rounds of countries are on the leaderboards (ADR 0046), and not of every way to
          play (ADR 0076). */}
      {(territories || !isRanked(mode.id, answerMethod)) && (
        <p className="start-no-board note">
          These rounds count for your own bests, but are on no leaderboard.
        </p>
      )}
    </div>
  );

  // It comes and goes with the settings: the button under it glides.
  const waitingNote = <Glide>{goOn && <WaitingNote {...roundProgress(goOn)} />}</Glide>;
  // Every description this screen can show: the longest one's height is kept, so the rows
  // below don't move when a choice changes it (issue #100).
  const descriptions = game.modes.flatMap(({ descriptions: texts }) => Object.values(texts));

  const specimen = game.start.kind === 'specimen';
  return (
    <section className={`start-screen start-screen--${game.start.kind} tint-${game.tint}`}>
      {/* The question picked, not the tile's name (ADR 0031): "Name the capital · Asia". */}
      <PageTitle title={pageTitle(...roundTitleParts(mode, settings))} />
      <div className="start-sheet">
        {game.start.kind === 'globe' && <RegionGlobe regions={regions} marks={game.start.marks} />}
        <div className="start-body">
          <div className="start-head">
            <BackLine />
            <h1 className="start-title">
              <span className="start-tint" aria-hidden="true" />
              {game.title}
            </h1>
            {description && (
              <div className="start-description note">
                <p>{description}</p>
                {descriptions.map((text) => (
                  <span key={text} data-text={text} aria-hidden="true" />
                ))}
              </div>
            )}
          </div>
          <RegionPicker
            legend="Region"
            regions={regions}
            counts={{ mode, territories }}
            onChoose={chooseRegions}
          />
          {specimen ? (
            <div className="start-columns">
              {/* Left out on a phone, inside the same wrappers: crossing the width keeps the
                  focus on a chip. */}
              {!narrow && <Specimen mode={mode} answerMethod={answerMethod} regions={regions} />}
              <div>
                {choices}
                {waitingNote}
                {foot}
              </div>
            </div>
          ) : (
            <>
              {choices}
              {waitingNote}
              {foot}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/** A click that follows the link here: no new tab or window (modifier keys, other buttons). */
const isPlainClick = (event: MouseEvent) =>
  event.button === 0 &&
  !event.defaultPrevented &&
  !(event.metaKey || event.altKey || event.ctrlKey || event.shiftKey);

/** The round waiting with these settings: where it stands, in words and as a scale bar. */
function WaitingNote({ question, total, right, segments }: ReturnType<typeof roundProgress>) {
  return (
    <div className="start-waiting">
      <p className="note">
        Your round is waiting at question <span className="figure">{question}</span> of{' '}
        <span className="figure">{total}</span>, <span className="figure">{right}</span> right.
      </p>
      <ScaleBar className="start-waiting-bar" segments={segments} />
    </div>
  );
}

/** On another game's (or setting's) start screen: what starting a round here drops. */
function DroppedNote({
  round,
  question,
}: {
  round: { modeId: string; regions: readonly string[] };
  question: number;
}) {
  const area = areaOfMode(round.modeId);
  const mode = findGameMode(round.modeId) ?? findModeFor(round.modeId);
  const title = mode?.title ?? round.modeId;
  const region = area ? AREA_WORDS[area].label : (regionsLabel(round.regions) ?? 'Whole world');
  return (
    <p className="start-dropped note">
      Starting drops your waiting round: {title} · {region}, question {question}.
    </p>
  );
}

export default StartScreen;
