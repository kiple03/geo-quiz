import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { Link } from 'react-router';
import { requireDataset, type GameData } from '../../data/load';
import type { Country } from '../../data/types';
import { FlagImage } from '../../flags/CountryFlag';
import DegreeFrame from '../../ui/DegreeFrame';
import { nameIndex, newFillGame, playingMs, readClose, readTyped } from '../fill/fillGame';
import { formatFillClock } from '../fill/fillSettings';
import { useTypingRoom } from '../fill/useTypingRoom';
import { clipTyped, TYPED_MAX_LENGTH } from '../typing/typedKey';
import { ignoreHeldEnter } from '../heldEnter';
import { countOf, endJourney, reachedOf, type Journey } from './journey';
import JourneyEnds from './JourneyEnds';
import {
  countriesText,
  LENGTH_LABELS,
  OVERLAND_ID,
  OVERLAND_TITLE,
  overlandSearchFor,
} from './overlandGames';
import { useCountries } from './useCountries';
import OverlandMap, { type CountryLook, type MapLine, type MarkedCountry } from './OverlandMap';
import { legsTaken, lineOf, nameCountry, overseasOnly, showCountry, type Borders } from './routes';

interface OverlandRoundProps {
  data: GameData;
  borders: Borders;
  journey: Journey;
  onChange: (next: Journey) => void;
}

/**
 * What the line under the field says. `free`: it cost nothing. `spelling` has how the name is
 * spelled.
 */
type Message = { kind: 'ok' | 'wrong' | 'free' | 'spelling'; text: string; key: number };

/** Typing as in Fill the map, with nothing found: what is named already is this game's matter. */
const NOTHING_FOUND = newFillGame({ region: null, hard: true }, 0);

/** How often the clock is drawn again, ms. */
const TICK_MS = 250;

/** The time so far. On its own, so its ticks don't draw the map again. */
function JourneyClock({ journey }: { journey: Journey }) {
  const over = journey.end !== undefined;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (over) return;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [over]);
  // Ticking, so hidden from screen readers: the results have the time.
  return (
    <p className="fill-clock figure" aria-hidden="true">
      {formatFillClock(playingMs(journey, now))}
    </p>
  );
}

/**
 * Travelling (ADR 0080), laid out as Fill the map: the ends, the count and the clock, the field,
 * the countries named, and the map. A name counts only on Enter, as each costs a country. How
 * many countries a perfect route has is never shown here: it would give the route away.
 */
function OverlandRound({ data, borders, journey, onChange }: OverlandRoundProps) {
  const { from, to, named, length } = journey;
  const over = journey.end !== undefined;
  const count = countOf(journey);
  const index = useMemo(() => nameIndex(data.countries, null), [data.countries]);
  const { capitalOf, nameOf } = useCountries(data);
  const [text, setText] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  const [latest, setLatest] = useState<MarkedCountry>();
  const [wrong, setWrong] = useState<MarkedCountry>();
  const [askingGiveUp, setAskingGiveUp] = useState(false);
  const [focused, setFocused] = useState(false);
  const keyRef = useRef(1);
  const fieldRef = useRef<HTMLInputElement>(null);
  const fieldId = useId();
  const sectionRef = useRef<HTMLDivElement>(null);
  const keyboard = useTypingRoom(sectionRef);

  // The field keeps the focus (ADR 0044), without moving the page.
  const focusField = () => fieldRef.current?.focus({ preventScroll: true });
  useLayoutEffect(focusField, []);
  const keepFocus = (event: MouseEvent) => {
    const own = (event.target as Element).closest('.fill-form, .fill-actions, a');
    if (!own) event.preventDefault();
  };

  const say = (kind: Message['kind'], words: string) =>
    setMessage({ kind, text: words, key: keyRef.current++ });

  const goOn = (next: Journey) =>
    onChange(lineOf(borders, next) ? endJourney(next, 'arrived', Date.now()) : next);

  const name = (country: Country) => {
    const { id } = country;
    if (!country.isCountry) return say('free', `${country.name} is a territory`);
    if (reachedOf(journey).has(id)) return say('free', `You already have ${country.name}`);
    const overseas = overseasOnly(borders, journey, id);
    if (overseas) return say('free', overseas);
    const next = nameCountry(borders, journey, id);
    const mark = { id, key: keyRef.current++ };
    if (next.named.at(-1)!.ok) {
      setLatest(mark);
      setWrong(undefined);
      say('ok', `✓ ${country.name}`);
    } else {
      setWrong(mark);
      say('wrong', `✗ ${country.name} doesn’t border your route`);
    }
    goOn(next);
  };

  /** Shows a country on the way, for one extra. */
  const show = (event: MouseEvent) => {
    // A double click asks once.
    if (over || event.detail > 1) return;
    const next = showCountry(borders, journey);
    const { id } = next.named.at(-1)!;
    setLatest({ id, key: keyRef.current++ });
    setWrong(undefined);
    say('ok', `${nameOf(id)}, shown for 1 extra`);
    goOn(next);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (over || text.trim() === '') return;
    const typed = readTyped(NOTHING_FOUND, index, text, true);
    if ('country' in typed) {
      name(typed.country);
      setText('');
      return;
    }
    const close = readClose(NOTHING_FOUND, index, text);
    if (close) say('spelling', close.spelling);
    else say('free', 'No country with that name');
  };

  /** Puts the right spelling in the field; it counts on Enter. */
  const fillIn = (spelling: string) => {
    setText(spelling);
    focusField();
  };
  const handleKeyDown = (event: KeyboardEvent) => {
    if (message?.kind !== 'spelling' || text === message.text) return;
    if (event.key !== 'Tab' || event.shiftKey) return;
    event.preventDefault();
    fillIn(message.text);
  };

  // Asking once more: focus on "Keep going", the safe answer.
  const keepGoingRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (askingGiveUp) keepGoingRef.current?.focus({ preventScroll: true });
  }, [askingGiveUp]);

  const looks = useMemo(
    () => new Map([...reachedOf(journey)].map((id): [string, CountryLook] => [id, 'route'])),
    [journey],
  );
  const lines = useMemo<MapLine[]>(
    () => [{ kind: 'mine', legs: legsTaken(borders, journey) }],
    [borders, journey],
  );
  const typing = focused && keyboard;

  return (
    <div
      ref={sectionRef}
      className={`fill-game fill-game--playing overland-game${typing ? ' fill-game--typing' : ''}`}
      // Capture: d3-zoom stops the event at the map.
      onMouseDownCapture={keepFocus}
    >
      <header className="fill-head">
        <h1 className="fill-title">{OVERLAND_TITLE}</h1>
        <p className="fill-area note">{LENGTH_LABELS[length]} journey</p>
        {/* The journey is kept, and the start page offers to go on with it (ADR 0052). */}
        <Link
          to={{ pathname: `/games/${OVERLAND_ID}`, search: overlandSearchFor(length) }}
          className="fill-leave"
        >
          Leave journey
        </Link>
      </header>
      <JourneyEnds from={from} to={to} nameOf={nameOf} labelled />
      <div className="fill-score">
        <p className="fill-count figure">
          <span className="fill-count-n">{count}</span>
          <span className="fill-count-of overland-count">
            {count === 1 ? 'country' : 'countries'}
          </span>
        </p>
        <JourneyClock journey={journey} />
      </div>
      <form className="fill-form" onSubmit={handleSubmit}>
        <label htmlFor={fieldId} className="visually-hidden">
          Type a country
        </label>
        <input
          ref={fieldRef}
          id={fieldId}
          className="fill-field"
          type="text"
          placeholder="Type a country"
          value={text}
          onChange={(event) => {
            setText(clipTyped(event.target.value));
            // About the text as it was.
            if (message?.kind === 'spelling') setMessage(null);
          }}
          onKeyDown={handleKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          maxLength={TYPED_MAX_LENGTH}
          // The letters must be right, so the phone mustn't "correct" a name.
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="words"
          spellCheck={false}
          enterKeyHint="go"
        />
      </form>
      <p className="fill-message note" aria-live="polite">
        {message?.kind === 'spelling' && (
          <span key={message.key} className="fill-message-text fill-message--spelling">
            Close! It’s spelled{' '}
            <button
              type="button"
              className="fill-spelling"
              // Keeps the focus in the field, or a phone's keyboard would close.
              onPointerDown={(event) => event.preventDefault()}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => fillIn(message.text)}
            >
              {message.text}
            </button>
            <span className="fill-spelling-keys">. Press Tab, then Enter</span>
          </span>
        )}
        {message && message.kind !== 'spelling' && (
          <span key={message.key} className={`fill-message-text overland-message--${message.kind}`}>
            {message.text}
            {(message.kind === 'ok' || message.kind === 'wrong') && (
              <span className="visually-hidden">. {countriesText(count)} so far.</span>
            )}
          </span>
        )}
      </p>
      {/* Nothing says how many a perfect route has. */}
      <ul className="overland-named" aria-label="Countries named">
        {named.map(({ id, ok, shown }, i) => (
          <li
            key={i}
            className={shown ? 'overland-named--shown' : ok ? undefined : 'overland-named--wrong'}
            title={nameOf(id)}
          >
            <FlagImage
              id={id}
              alt={`${nameOf(id)}${shown ? ', shown for 1 extra' : ok ? '' : ', not on your route'}`}
            />
          </li>
        ))}
      </ul>
      <div className="fill-actions">
        {askingGiveUp ? (
          <div className="fill-give-up-ask">
            <span>Give up?</span>
            <button
              type="button"
              className="button"
              onClick={() => over || onChange(endJourney(journey, 'gave-up', Date.now()))}
            >
              Yes
            </button>
            <button
              ref={keepGoingRef}
              type="button"
              className="button"
              onClick={() => {
                setAskingGiveUp(false);
                focusField();
              }}
            >
              Keep going
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              className="button overland-show"
              // The focus stays where it is, so a phone's keyboard neither opens nor closes.
              onPointerDown={(event) => event.preventDefault()}
              onMouseDown={(event) => event.preventDefault()}
              onKeyDown={ignoreHeldEnter}
              onClick={show}
            >
              Show a country <b>+1</b>
            </button>
            <button
              type="button"
              className="button fill-give-up"
              onClick={() => setAskingGiveUp(true)}
            >
              Give up
            </button>
          </>
        )}
      </div>
      <DegreeFrame className="fill-frame">
        <OverlandMap
          world={requireDataset(data, 'world')}
          ends={[from, to]}
          looks={looks}
          lines={lines}
          capitalOf={capitalOf}
          nameOf={nameOf}
          latest={latest}
          wrong={wrong}
          label={`The way from ${nameOf(from)} to ${nameOf(to)}: ${countriesText(named.length)} named`}
        />
      </DegreeFrame>
    </div>
  );
}

export default OverlandRound;
