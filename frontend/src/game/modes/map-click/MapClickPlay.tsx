import type { Position } from 'geojson';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { countryName, requireDataset } from '../../../data/load';
import CountryFlag from '../../../flags/CountryFlag';
import { countryDetail } from '../../../map/detail';
import { formatKm, missDistance } from '../../../map/distance';
import { getMapGeometry } from '../../../map/geometry';
import { PHONE_WORLD_STYLE, usePhoneWorld } from '../../../map/phoneWorld';
import WorldMap, { type AnswerMark, type MapHighlight, type MapPoint } from '../../../map/WorldMap';
import type { WorldTopology } from '../../../data/types';
import DegreeFrame from '../../../ui/DegreeFrame';
import { AREA_WORDS } from '../../areas/areaGames';
import MapPanels from '../../areas/MapPanels';
import { wrappingNameStyle } from '../../nameStyle';
import { regionsFrame } from '../../regions';
import { countryIdsInRound } from '../../setup';
import TypedAnswer from '../../typing/TypedAnswer';
import type { PlayProps } from '../types';
import './MapClickPlay.css';

/**
 * One map question (ADR 0018, Quiz page). Clicking: "Find <country>", then a pin where
 * the player clicked; right, the country fills green as its border inks in; wrong, a
 * dashed line to the right country, how far off, and which way. Typing (ADR 0023): the
 * map marks a country and the player types its name; the answer is shown the same way,
 * from the country the text named. Also "Find the county" and "Find the state" (ADR 0069).
 */
function MapClickPlay({
  data,
  config,
  question,
  history,
  firstShown,
  feedback,
  onAnswer,
  onTypedAnswer,
  onWaited,
}: PlayProps) {
  const world = requireDataset(data, 'world');
  const typing = config.answerMethod === 'type';
  const targetName = countryName(data, question.targetId);
  // In a region round, only that region's countries can be clicked or reached with the
  // keyboard; the rest of the world is neutral land (ADR 0006).
  const clickableIds = useMemo(() => countryIdsInRound(data, config), [data, config]);
  const homeArea = useMemo(() => regionsFrame(config.regions), [config.regions]);
  const { areas } = data;
  // Not with the territories, as some are outside that view.
  const phoneWorld = usePhoneWorld(!homeArea && !areas && !config.territories);
  /** The map a place is on: the game's, but for Alaska and Hawaii. */
  const mapOf = (id: string) =>
    areas?.maps.find((map) => getMapGeometry(map).shapes.some((s) => s.id === id)) ?? world;
  // Where the player answered. The component is new for every question (RoundView).
  const [clickedAt, setClickedAt] = useState<MapPoint | null>(null);

  // "N km off" is measured on the asked country's finer outline (ADR 0042), loaded while it
  // is asked; without it, on the map's shape. The outline is the one there when the answer
  // came, so the number never changes while it is shown.
  const [outline, setOutline] = useState<{ id: string; lines: Position[][] } | null>(null);
  useEffect(() => {
    if (areas) return; // Their maps are fine enough as they are.
    let live = true;
    countryDetail(question.targetId).then(
      (detail) => {
        if (live && detail) {
          setOutline({ id: detail.id, lines: detail.outline.geometry.coordinates });
        }
      },
      () => {}, // the map's shape will do
    );
    return () => {
      live = false;
    };
  }, [areas, question.targetId]);
  const [measuredOn, setMeasuredOn] = useState<{ lines?: Position[][] } | null>(null);
  if (feedback && !measuredOn) {
    setMeasuredOn({ lines: outline?.id === question.targetId ? outline.lines : undefined });
  } else if (!feedback && measuredOn) {
    setMeasuredOn(null);
  }
  // Where the answer was given: the click, else the chosen country's middle. None for a
  // typed text that named no country.
  const answeredMap = mapOf(feedback?.answer ?? '');
  const targetMap = mapOf(question.targetId);
  const point = feedback
    ? (clickedAt ??
      getMapGeometry(answeredMap).shapes.find((s) => s.id === feedback.answer)?.labelPoint ??
      null)
    : null;
  // Worked out once per answer: a long coast takes a while.
  const missed = feedback && !feedback.correct && feedback.answer !== '';
  const miss = useMemo(
    () =>
      missed && measuredOn && point
        ? missDistance(
            targetMap,
            question.targetId,
            answeredMap === targetMap ? point : onMap(targetMap, answeredMap, point),
            measuredOn.lines,
          )
        : null,
    [missed, measuredOn, point, answeredMap, targetMap, question.targetId],
  );

  // Countries asked earlier in the round stay marked: found it, or missed it.
  const highlights: Record<string, MapHighlight> = {};
  for (const { question: q, correct } of history) {
    highlights[q.targetId] = correct ? 'past-correct' : 'past-wrong';
  }

  // The asked country's name, with its flag once the answer is in: while asking by
  // typing, both are the answer.
  const target = (
    <strong>
      <CountryFlag data={data} id={question.targetId} />
      {targetName}
    </strong>
  );
  let message: ReactNode = '';
  let answer: AnswerMark | undefined;
  if (feedback) {
    if (feedback.correct) {
      highlights[question.targetId] = 'correct';
      message = (
        <>
          <span className="map-click-mark" aria-hidden="true">
            ✓
          </span>{' '}
          Right, that’s {target}.
        </>
      );
      if (point) answer = { point, correct: true };
    } else if (feedback.answer === '') {
      highlights[question.targetId] = 'reveal';
      message = (
        <>
          <span className="map-click-mark" aria-hidden="true">
            ✗
          </span>{' '}
          That’s {target}.
        </>
      );
    } else {
      highlights[feedback.answer] = 'wrong';
      highlights[question.targetId] = 'reveal';
      // The number and its unit stay on one line.
      const km = miss && `${formatKm(miss.km)}\u00a0km`;
      const answered = (
        <>
          <CountryFlag data={data} id={feedback.answer} />
          <strong>{countryName(data, feedback.answer)}</strong>
        </>
      );
      let where: ReactNode;
      if (typing) {
        // The marked country is the one asked; say how far the named one is from it.
        where = miss ? (
          <>
            That’s {target}; {answered} is {km} away.
          </>
        ) : (
          <>
            That’s {target}, not {answered}.
          </>
        );
      } else {
        where = miss ? (
          <>
            That’s {answered}. {target} is {km} to the {miss.direction}.
          </>
        ) : (
          <>
            That’s {answered}. {target} is marked on the map.
          </>
        );
      }
      message = (
        <>
          <span className="map-click-mark" aria-hidden="true">
            ✗
          </span>{' '}
          {where}
        </>
      );
      if (point) {
        answer = {
          point,
          correct: false,
          miss: miss
            ? {
                // No line from one map to another.
                edge: answeredMap === targetMap ? miss.edge : undefined,
                label: `${km} off`,
              }
            : undefined,
        };
      }
    }
  } else if (typing) {
    highlights[question.targetId] = 'asked';
  }

  const answerAt = (id: string, point: MapPoint) => {
    setClickedAt(point);
    onAnswer(id);
  };

  let revealIds: string[] | undefined;
  let ringIds: string[] | undefined;
  if (feedback && !feedback.correct) {
    // After a miss, make sure both the answer and the right country are on screen, and
    // circle the right one, in case it is too small to see.
    revealIds = feedback.answer ? [feedback.answer, question.targetId] : [question.targetId];
    ringIds = [question.targetId];
  } else if (typing) {
    // The country to name: brought into view, and circled while too small to see.
    revealIds = [question.targetId];
    ringIds = [question.targetId];
  }

  return (
    <div
      className={`map-click${phoneWorld ? ' map-click--world' : ''}`}
      style={phoneWorld && PHONE_WORLD_STYLE}
    >
      <p className="game-prompt map-click-prompt">
        {typing ? (
          // No name to show: one short line, so the field above the map stays in view.
          <span className="map-click-verb">Name the marked country</span>
        ) : (
          <>
            <span className="map-click-verb">Find</span>{' '}
            <strong style={wrappingNameStyle(targetName)}>
              <CountryFlag data={data} id={question.targetId} />
              {targetName}
            </strong>
          </>
        )}
      </p>
      {typing && (
        // Above the map, so the player sees what they type on a short screen too.
        <TypedAnswer
          label="Name of the marked country"
          feedback={feedback}
          rightAnswer={targetName}
          onAnswer={onTypedAnswer}
        />
      )}
      <DegreeFrame className="map-click-frame">
        <MapPanels data={data} world={world}>
          {(map, boxed) => (
            <WorldMap
              onWaited={boxed ? undefined : onWaited}
              world={map}
              fixed={boxed}
              places={data.areas && AREA_WORDS[data.areas.country].many}
              clickableIds={clickableIds}
              highlights={highlights}
              onCountryClick={feedback || typing ? undefined : answerAt}
              answer={map === answeredMap ? answer : undefined}
              revealIds={revealIds}
              ringIds={ringIds}
              // The first question starts on the round's region, or the whole world; the next ones
              // zoom out from where the last one ended (ADR 0062), but not when the round has just
              // come on screen (ADR 0029).
              initialView={firstShown || boxed ? 'home' : 'return'}
              homeArea={homeArea ?? phoneWorld}
              // Keyboard and screen-reader play (ADR 0005). Typing needs the field instead.
              description={typing ? 'Name the marked country' : `Find ${targetName}`}
              nameOf={(id) => countryName(data, id)}
              focusTarget={!typing && !boxed}
            />
          )}
        </MapPanels>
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

/** A point of one map on another. */
const onMap = (to: WorldTopology, from: WorldTopology, point: MapPoint) =>
  getMapGeometry(to).toPoint(getMapGeometry(from).toLonLat(point));

export default MapClickPlay;
