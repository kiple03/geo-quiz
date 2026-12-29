import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { City, LonLat } from '../../data/cities';
import { countryName, requireDataset, type GameData } from '../../data/load';
import CountryFlag from '../../flags/CountryFlag';
import { compassDirection } from '../../map/distance';
import { PHONE_WORLD_STYLE, usePhoneWorld } from '../../map/phoneWorld';
import DegreeFrame from '../../ui/DegreeFrame';
import { focusInPlace } from '../../ui/focusInPlace';
import ScaleBar from '../../ui/ScaleBar';
import { wrappingNameStyle } from '../nameStyle';
import '../modes/map-click/MapClickPlay.css';
import CityMap, { type CityArea, type CityMark } from './CityMap';
import {
  answerAt,
  isAnswered,
  isFound,
  segmentsOf,
  type CityGuess,
  type CityRound,
} from './cityRound';
import { kmToCity } from './cityRules';
import { ignoreHeldEnter } from '../heldEnter';
import { kmText } from './kmText';
import { useRegionOnMap } from './useRegionOnMap';

interface CityQuestionProps {
  data: GameData;
  round: CityRound;
  city: City;
  onGuess: (guess: CityGuess) => void;
  onHint: () => void;
  onNext: () => void;
}

/**
 * The city to find (ADR 0078): its name, the tries, and the map, laid out like the map game's
 * question (`modes/map-click`). A guess is placed first and then given, so a slip of the finger
 * costs nothing.
 */
function CityQuestion({ data, round, city, onGuess, onHint, onNext }: CityQuestionProps) {
  const { rules, index, cities } = round;
  const answer = answerAt(round, index);
  const { guesses, hinted } = answer;
  const found = isFound(round, answer);
  const answered = isAnswered(round, answer);
  const last = guesses.at(-1);
  const [marker, setMarker] = useState<LonLat | null>(null);
  const { frame, inPlay } = useRegionOnMap(data, round.region);
  const phoneWorld = usePhoneWorld(!frame);

  const guess = () => {
    if (!marker || answered) return;
    onGuess({ at: marker, km: kmToCity(marker, city) });
    setMarker(null);
  };
  const goOn = answered ? onNext : guess;

  // A new city: the map has the focus, for the arrow keys (ADR 0005), unless the player is
  // elsewhere on the page.
  const roundRef = useRef<HTMLDivElement>(null);
  const focusMap = () =>
    focusInPlace(roundRef.current?.querySelector<SVGElement>('[data-autofocus]') ?? null);
  useEffect(() => {
    const active = document.activeElement;
    if (active && active !== document.body && !roundRef.current?.contains(active)) return;
    focusMap();
    roundRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [index]);

  const told = ({ at, km }: CityGuess) =>
    rules.tells === 'direction' ? `${kmText(km)} ${compassDirection(at, city.at)}` : kmText(km);
  const misses = found ? guesses.slice(0, -1) : guesses;
  const marks: CityMark[] = misses.map((miss) => ({
    at: miss.at,
    kind: 'miss',
    label: answered ? undefined : told(miss),
  }));
  const areas: CityArea[] = [];
  if (marker) {
    marks.push({ at: marker, kind: 'marker' });
    areas.push({ at: marker, km: rules.km, kind: 'marker' });
  }
  if (answered && last) {
    areas.push({ at: city.at, km: city.radius, kind: 'city' });
    areas.push({ at: last.at, km: rules.km, kind: found ? 'found' : 'missed' });
    if (found) marks.push({ at: last.at, kind: 'found' });
    marks.push({ at: city.at, kind: 'city', label: city.name });
  }

  const nameOf = (id: string) => countryName(data, id);
  let message: ReactNode = '';
  if (last) {
    const km = kmText(last.km);
    let text: ReactNode = (
      <>
        <strong>{km}</strong> away.
      </>
    );
    if (found && Math.round(last.km) === 0) text = <>Found, your marker is in the city.</>;
    else if (found) text = <>Found, {km} from your marker.</>;
    else if (answered) text = <>Your last marker was {km} away.</>;
    else if (rules.tells === 'direction') {
      text = (
        <>
          It’s <strong>{km}</strong> to the {compassDirection(last.at, city.at)}.
        </>
      );
    }
    message = (
      <>
        <span className="map-click-mark" aria-hidden="true">
          {found ? '✓' : '✗'}
        </span>{' '}
        {text}
      </>
    );
  }

  const triesLeft = rules.tries - guesses.length;
  const showCountry = hinted || answered;
  return (
    <div className="round city-round" ref={roundRef} tabIndex={-1}>
      <div className="round-progress">
        <div className="round-scale">
          <ScaleBar className="round-scale-bar" segments={segmentsOf(round)} />
        </div>
        <p className="round-count note">
          City {index + 1} of {cities.length}
        </p>
      </div>
      <div
        className={`map-click${phoneWorld ? ' map-click--world' : ''}`}
        style={phoneWorld && PHONE_WORLD_STYLE}
      >
        <div className="game-prompt map-click-prompt">
          <span className="map-click-verb">
            Find
            <span
              className="city-tries"
              role="img"
              aria-label={triesLeft === 1 ? '1 try left' : `${triesLeft} tries left`}
            >
              {Array.from({ length: rules.tries }, (_, i) => (
                <i
                  key={i}
                  data-used={
                    i >= guesses.length
                      ? undefined
                      : found && i === guesses.length - 1
                        ? 'found'
                        : 'miss'
                  }
                />
              ))}
            </span>
          </span>
          <strong style={wrappingNameStyle(city.name)}>
            <span>{city.name}</span>
          </strong>
          {/* Its line is kept, so nothing moves when it shows. */}
          <div className="city-country-line" aria-live="polite">
            {showCountry ? (
              <span className="city-where">
                <CountryFlag data={data} id={city.country} />
                {nameOf(city.country)}
              </span>
            ) : (
              '\u00a0'
            )}
          </div>
        </div>
        <DegreeFrame className="map-click-frame">
          <CityMap
            world={requireDataset(data, 'world')}
            homeArea={frame ?? phoneWorld}
            question={index}
            inPlay={inPlay}
            shownCountry={answered ? { id: city.country, found } : undefined}
            marks={marks}
            areas={areas}
            show={answered && last ? [city.at, last.at] : undefined}
            placing={{
              description: `Find ${city.name}`,
              marker,
              from: last?.at ?? null,
              onPlace: answered ? undefined : setMarker,
              onEnter: goOn,
              nameOf,
            }}
          />
        </DegreeFrame>
        {/* Always rendered, so screen readers announce it when it changes. */}
        <p
          className="game-feedback map-click-feedback"
          role="status"
          data-correct={last ? found : undefined}
        >
          {message}
        </p>
      </div>
      <div className="round-next city-buttons">
        {rules.hint && !showCountry && guesses.length > 0 && (
          <button
            type="button"
            className="button"
            onClick={() => {
              onHint();
              // This button is gone then.
              focusMap();
            }}
          >
            Show country
          </button>
        )}
        {/* One button throughout, so it keeps the focus: `aria-disabled` rather than `disabled`. */}
        <button
          type="button"
          className="button button--primary"
          aria-disabled={!answered && !marker}
          onKeyDown={ignoreHeldEnter}
          onClick={(event) => {
            // The second click of a double one: the first gave the guess.
            if (answered && event.detail > 1) return;
            goOn();
          }}
        >
          {!answered ? 'Guess' : index + 1 === cities.length ? 'See results' : 'Next city'}
        </button>
      </div>
    </div>
  );
}

export default CityQuestion;
