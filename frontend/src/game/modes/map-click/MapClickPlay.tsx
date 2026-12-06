import { useMemo, useState, type ReactNode } from 'react';
import { countryName, requireDataset } from '../../../data/load';
import CountryFlag from '../../../flags/CountryFlag';
import { formatKm, missDistance } from '../../../map/distance';
import { getMapGeometry } from '../../../map/geometry';
import WorldMap, { type AnswerMark, type MapHighlight, type MapPoint } from '../../../map/WorldMap';
import DegreeFrame from '../../../ui/DegreeFrame';
import { regionsFrame } from '../../regions';
import { countryIdsInRound } from '../../setup';
import type { PlayProps } from '../types';
import './MapClickPlay.css';

/**
 * One map-click question: "Find <country>", then the map shows the answer (ADR 0018,
 * Quiz page): a pin where the player clicked; right, the country fills green as its
 * border inks in; wrong, a dashed line to the right country, how far off, and which way.
 */
function MapClickPlay({ data, config, question, history, feedback, onAnswer }: PlayProps) {
  const world = requireDataset(data, 'world');
  const targetName = countryName(data, question.targetId);
  // In a region round, only that region's countries can be clicked or reached with the
  // keyboard; the rest of the world is neutral land (ADR 0006).
  const clickableIds = useMemo(() => countryIdsInRound(data, config), [data, config]);
  const homeArea = useMemo(() => regionsFrame(config.regions), [config.regions]);
  // Where the player answered. The component is new for every question (RoundView).
  const [clickedAt, setClickedAt] = useState<MapPoint | null>(null);

  // Countries asked earlier in the round stay marked: found it, or missed it.
  const highlights: Record<string, MapHighlight> = {};
  for (const { question: q, correct } of history) {
    highlights[q.targetId] = correct ? 'past-correct' : 'past-wrong';
  }

  let message: ReactNode = '';
  let answer: AnswerMark | undefined;
  if (feedback) {
    // Where the answer was given; the chosen country's middle if that's not known.
    const point =
      clickedAt ??
      getMapGeometry(world).shapes.find((s) => s.id === feedback.answer)?.labelPoint ??
      null;
    if (feedback.correct) {
      highlights[question.targetId] = 'correct';
      message = (
        <>
          <span className="map-click-mark" aria-hidden="true">
            ✓
          </span>{' '}
          Right, that’s <strong>{targetName}</strong>.
        </>
      );
      if (point) answer = { point, correct: true };
    } else {
      highlights[feedback.answer] = 'wrong';
      highlights[question.targetId] = 'reveal';
      const miss = point && missDistance(world, question.targetId, point);
      const km = miss && formatKm(miss.km);
      message = (
        <>
          <span className="map-click-mark" aria-hidden="true">
            ✗
          </span>{' '}
          That’s <CountryFlag data={data} id={feedback.answer} />
          <strong>{countryName(data, feedback.answer)}</strong>.{' '}
          {miss ? (
            <>
              <strong>{targetName}</strong> is {km} km to the {miss.direction}.
            </>
          ) : (
            <>
              <strong>{targetName}</strong> is marked on the map.
            </>
          )}
        </>
      );
      if (point) {
        answer = {
          point,
          correct: false,
          miss: miss ? { edge: miss.edge ?? undefined, label: `${km} km off` } : undefined,
        };
      }
    }
  }

  const answerAt = (id: string, point: MapPoint) => {
    setClickedAt(point);
    onAnswer(id);
  };

  return (
    <div className="map-click">
      <p className="game-prompt map-click-prompt">
        <span className="map-click-verb">Find</span>{' '}
        <strong>
          <CountryFlag data={data} id={question.targetId} />
          {targetName}
        </strong>
      </p>
      <DegreeFrame className="map-click-frame">
        <WorldMap
          world={world}
          clickableIds={clickableIds}
          highlights={highlights}
          onCountryClick={feedback ? undefined : answerAt}
          answer={answer}
          // After a miss, make sure both the click and the right answer are on screen.
          revealIds={
            feedback && !feedback.correct ? [feedback.answer, question.targetId] : undefined
          }
          // ...and circle the right answer, in case it is too small to see.
          ringIds={feedback && !feedback.correct ? [question.targetId] : undefined}
          // Keep the player's zoom between questions; a new round starts on its region,
          // or the whole world.
          initialView={history.length === 0 ? 'home' : 'previous'}
          homeArea={homeArea}
          // Keyboard and screen-reader play (ADR 0005).
          description={`Find ${targetName}`}
          nameOf={(id) => countryName(data, id)}
          focusTarget
        />
      </DegreeFrame>
      {/* Always rendered, so screen readers announce the feedback when it appears. */}
      <p
        className="game-feedback map-click-feedback"
        role="status"
        data-correct={feedback?.correct}
      >
        {message}
      </p>
    </div>
  );
}

export default MapClickPlay;
