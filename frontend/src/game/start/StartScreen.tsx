import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import type { AnswerMethod } from '../engine/types';
import { bestFor } from '../../data/rounds';
import { findGameMode } from '../modes/registry';
import { tileOf } from '../modes/tiles';
import {
  ANSWER_METHOD_LABELS,
  defaultAnswerMethod,
  roundConfigFromSearch,
  roundSearchFor,
} from '../settings';
import { usePlayerBests } from '../usePlayerBests';
import NotFound from '../../screens/NotFound';
import { formatScoreAndTime } from '../../screens/format';
import { REGION_OPTIONS, regionChoice, regionsForChoice } from '../../screens/regionChoice';
import ChipPicker from '../../ui/ChipPicker';
import RegionGlobe from './RegionGlobe';
import Specimen from './Specimen';
import './StartScreen.css';

/**
 * A game's start screen (ADR 0018, Screens; ADR 0024), `/games/:modeId`: what the game
 * is, the choices (the question for a tile with two directions, the answer method, the
 * region), the player's best for exactly these settings and the start button. Every
 * choice is in the URL, like the round's own settings (ADR 0006), and the start button
 * passes them on to `/play/:modeId`.
 */
function StartScreen() {
  const { modeId } = useParams();
  const mode = findGameMode(modeId);
  const tile = tileOf(modeId);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const bests = usePlayerBests();

  if (!mode || !tile) {
    return (
      <NotFound>
        There is no game called <span className="not-found-path">“{modeId}”</span>.
      </NotFound>
    );
  }

  const { answerMethod, regions } = roundConfigFromSearch(mode.id, searchParams);
  const settings = { modeId: mode.id, answerMethod, regions };
  const search = roundSearchFor(settings);

  // The other direction keeps the answer method when it offers it, as on the
  // leaderboard: typing capitals goes on to typing "Whose capital?".
  const chooseQuestion = (id: string) => {
    const offered = findGameMode(id)?.answerMethods.includes(answerMethod);
    const method = offered ? answerMethod : defaultAnswerMethod(id);
    navigate(
      {
        pathname: `/games/${id}`,
        search: roundSearchFor({ modeId: id, answerMethod: method, regions }),
      },
      { replace: true },
    );
  };
  const chooseMethod = (value: string) =>
    setSearchParams(roundSearchFor({ ...settings, answerMethod: value as AnswerMethod }), {
      replace: true,
    });
  const chooseRegion = (value: string) =>
    setSearchParams(roundSearchFor({ ...settings, regions: regionsForChoice(value) }), {
      replace: true,
    });

  const best = bests && bestFor(bests, settings);
  const description = mode.descriptions[answerMethod];
  const [onlyMethod] = mode.answerMethods;

  const choices = (
    <div className="start-choices">
      {tile.modes.length > 1 && (
        <ChipPicker
          legend="Question"
          name="question"
          options={tile.modes.map(({ id, title }) => ({ value: id, label: title }))}
          checked={mode.id}
          onChoose={chooseQuestion}
        />
      )}
      {mode.answerMethods.length > 1 ? (
        <ChipPicker
          legend="Answer by"
          name="answer"
          options={mode.answerMethods.map((method) => ({
            value: method,
            label: ANSWER_METHOD_LABELS[method],
          }))}
          checked={answerMethod}
          onChoose={chooseMethod}
        />
      ) : (
        <div className="start-only">
          <p className="chip-picker-legend">Answer by</p>
          <p className="note">{ANSWER_METHOD_LABELS[onlyMethod]}, the only way for this question</p>
        </div>
      )}
      <ChipPicker
        legend="Region"
        name="region"
        options={REGION_OPTIONS}
        // Several regions (a link from such a round) check none but are kept.
        checked={regionChoice(regions)}
        onChoose={chooseRegion}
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
      <Link className="button button--map" to={{ pathname: `/play/${mode.id}`, search }}>
        Start the round
      </Link>
    </div>
  );

  const specimen = tile.start.kind === 'specimen';
  return (
    <section className={`start-screen start-screen--${tile.start.kind} tint-${tile.tint}`}>
      <div className="start-sheet">
        {tile.start.kind === 'globe' && <RegionGlobe regions={regions} marks={tile.start.marks} />}
        <div className="start-body">
          <div className="start-head">
            <Link
              className="start-back"
              to={{ pathname: '/', search: roundSearchFor({ regions }) }}
            >
              Back to the atlas
            </Link>
            <h1 className="start-title">
              <span className="start-tint" aria-hidden="true" />
              {tile.title}
            </h1>
            {description && <p className="start-description note">{description}</p>}
          </div>
          {specimen ? (
            <div className="start-columns">
              <Specimen mode={mode} answerMethod={answerMethod} regions={regions} />
              <div>
                {choices}
                {foot}
              </div>
            </div>
          ) : (
            <>
              {choices}
              {foot}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

export default StartScreen;
