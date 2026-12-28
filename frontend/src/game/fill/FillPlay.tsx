import {
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { fillBestFor, isBetterFill, type SavedFill } from '../../data/fillResults';
import { requireDataset, type GameData } from '../../data/load';
import type { Country } from '../../data/types';
import DegreeFrame from '../../ui/DegreeFrame';
import { AREA_WORDS } from '../areas/areaGames';
import MapPanels from '../areas/MapPanels';
import { randomUuid } from '../engine/random';
import { findRegionByName, REGIONS } from '../regions';
import { useOwnerLeft } from '../useOwner';
import { dropShownResults, keepShownResults, shownMapAt } from '../shownResults';
import { clipTyped, TYPED_MAX_LENGTH } from '../typing/typedKey';
import FillEnd from './FillEnd';
import {
  addFound,
  durationOf,
  areaCountries,
  canGoOnWithFill,
  finish,
  HINT_MS,
  nameIndex,
  newFillGame,
  pauseClock,
  playingMs,
  readClose,
  readTyped,
  resumeClock,
  startClock,
  WAIT_MS,
  type FillGame,
  type FillSettings,
} from './fillGame';
import type { FillMapHandle } from './FillMapPointer';
import FillMap, { type MapMark } from './FillMap';
import {
  fillAreaLabel,
  fillIdOf,
  fillSearchFor,
  FILL_TITLE,
  formatFillClock,
} from './fillSettings';
import FillSaveNote from './FillSaveNote';
import { dropKeptFill, finishedFillFor, keepPlayingFill, playingFillFor } from './keptGame';
import FlagPanel from './FlagPanel';
import FoundNames from './FoundNames';
import { useFillBests } from './useFillBests';
import WorldFlags, { type RegionFound } from './WorldFlags';

interface FillPlayProps {
  data: GameData;
  settings: FillSettings;
  /** The logged-in player, if known: someone else's game never comes back for them. */
  player: string | undefined;
  /**
   * The player who just logged in to save a game kept for these settings: it is shown, and
   * saved, instead of a new game.
   */
  resumeFor?: string;
  /** The game turned out to be another player's: they need a new one. */
  onNotTheirs: () => void;
  /** A new game in the region (or country) picked at the end (ADR 0051). */
  onPlayAgain: (next: FillSettings) => void;
}

/** What the line under the field says (ADR 0044): never red. `close` names
 * nothing; `spelling` has how the name is spelled. */
type Message = {
  kind: 'found' | 'already' | 'territory' | 'elsewhere' | 'close' | 'spelling';
  name: string;
  key: number;
} | null;

/** The time, for the clock and the kept game (the same clock, so a reload keeps it). */
const clockNow = () => Date.now();

/** How often the clock is drawn again, ms. */
const TICK_MS = 250;

/**
 * The phone layouts (FillScreen.css), upright and held sideways: the field on top, the header
 * hidden while the keyboard is open. Sideways only for fingers: a laptop's window may be made
 * as low, and has no keyboard to make room for.
 */
const PHONE = '(max-width: 760px), (max-height: 500px) and (pointer: coarse)';

/** Keeps the game in the tab, its clock stopped where it is now (ADR 0047). */
function keepNow(game: FillGame, owner: string | undefined) {
  // A game that ended isn't waiting any more; one never started isn't worth going on with.
  if (game.end) {
    if (playingFillFor(game, owner)) dropKeptFill();
    return;
  }
  if (game.clock.kind === 'idle') return;
  keepPlayingFill(pauseClock(game, clockNow()), owner);
}

/**
 * One game of Fill the map (ADR 0044): the column (title, count and clock, the field, the
 * message, the flags, "Give up"), the map beside it; at the end the column gives way
 * to the result, and the map stays where it is.
 */
function FillPlay({ data, settings, player, resumeFor, onNotTheirs, onPlayAgain }: FillPlayProps) {
  const world = requireDataset(data, 'world');
  const area = useMemo(
    () => areaCountries(data.countries, settings.region),
    [data.countries, settings.region],
  );
  const areaIds = useMemo(() => new Set(area.map((c) => c.id)), [area]);
  const index = useMemo(
    () => nameIndex(data.countries, settings.region),
    [data.countries, settings.region],
  );
  const { areas } = data;
  const tintOf = useMemo(() => {
    // Counties and states have a tint each, unlike their neighbours' (ADR 0069).
    const tints = new Map(areas?.places.map(({ id, tint }) => [id, tint]));
    return (id: string) =>
      tints.get(id) ?? findRegionByName(data.countriesById.get(id)?.region ?? '')?.tint;
  }, [areas, data.countriesById]);
  const words = areas ? AREA_WORDS[areas.country] : { one: 'country', many: 'countries' };

  // A finished game kept for saving after a login is shown again; a game left with these
  // settings goes on, its clock running at once (ADR 0044). Read once per mount.
  const [toSave] = useState(() =>
    resumeFor === undefined ? undefined : finishedFillFor(settings, resumeFor),
  );
  // Back on a finished map (or a reload): it shows again (ADR 0052).
  const { key: entry } = useLocation();
  const [shown] = useState(() => (toSave ? undefined : shownMapAt(entry, settings, player)));
  const finished = toSave ?? (shown && { game: shown.game, resultId: shown.id });
  const [kept] = useState(() => {
    const left = finished ? undefined : playingFillFor(settings, player);
    return left && canGoOnWithFill(left.game, data.countries) ? left : undefined;
  });
  const [game, setGameState] = useState<FillGame>(() => {
    if (finished) return finished.game;
    return kept ? resumeClock(kept.game, clockNow()) : newFillGame(settings, area.length);
  });
  // Whose game it is, also while the server can't say who plays (ADR 0029).
  const [owner, setOwner] = useState(shown?.owner ?? kept?.owner ?? player);
  if (owner === undefined && player !== undefined) setOwner(player);
  // The session may answer late, and name someone else.
  const notTheirs =
    owner !== undefined && player !== undefined && owner.toLowerCase() !== player.toLowerCase();
  const leaveToOwner = useEffectEvent(onNotTheirs);
  useEffect(() => {
    if (notTheirs) leaveToOwner();
  }, [notTheirs]);
  // The id it is saved under: a new one each time a game is taken up (ADR 0029).
  const [resultId] = useState(() => finished?.resultId ?? randomUuid());
  // The best before this game, read once when it starts: "New best" is measured against it.
  const fillBests = useFillBests();
  const [bestBefore, setBestBefore] = useState<{ best: SavedFill | null } | undefined>(
    shown?.saved && { best: shown.before ?? null },
  );
  if (bestBefore === undefined && fillBests.settled) {
    const known = fillBests.bests && fillBestFor(fillBests.bests, settings.region, settings.hard);
    setBestBefore({ best: known?.best ?? null });
  }
  const [saved, setSaved] = useState(shown?.saved !== undefined);
  const onSaved = useCallback(() => setSaved(true), []);
  const gameRef = useRef(game);
  const setGame = (next: FillGame) => {
    gameRef.current = next;
    setGameState(next);
  };

  const [text, setText] = useState('');
  const [message, setMessage] = useState<Message>(null);
  const [latest, setLatest] = useState<MapMark | undefined>(() => {
    const last = game.found.at(-1);
    return last && { id: last.id, key: 0 };
  });
  const [pulse, setPulse] = useState<MapMark | undefined>();
  const [askingGiveUp, setAskingGiveUp] = useState(false);
  const [focused, setFocused] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const [now, setNow] = useState(() => clockNow());
  const waitRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const keyRef = useRef(1);
  const fieldRef = useRef<HTMLInputElement>(null);
  const giveUpRef = useRef<HTMLButtonElement>(null);
  const keepGoingRef = useRef<HTMLButtonElement>(null);
  const fieldId = useId();

  // Kept after every change, and when leaving: another page, a reload, the tab hidden
  // (in case it is discarded). Hiding isn't leaving: the clock goes on (ADR 0029).
  const keep = useEffectEvent(() => keepNow(gameRef.current, owner));
  // The page left for another site and shown again as it was (the browser's back/forward
  // cache): the time away doesn't count.
  const comeBack = useEffectEvent((leftAt: number) => {
    const back = clockNow();
    setGame(resumeClock(pauseClock(gameRef.current, leftAt), back));
    setNow(back);
  });
  useEffect(() => keep(), [game]);
  useEffect(() => {
    let leftAt: number | undefined;
    const onHide = () => {
      leftAt = clockNow();
      keep();
    };
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted && leftAt !== undefined) comeBack(leftAt);
      leftAt = undefined;
    };
    const onVisibility = () => document.visibilityState === 'hidden' && keep();
    window.addEventListener('pagehide', onHide);
    window.addEventListener('pageshow', onShow);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('pageshow', onShow);
      document.removeEventListener('visibilitychange', onVisibility);
      keep();
      clearTimeout(waitRef.current);
    };
  }, []);

  // The end is kept for Back; the last results are history once another map has begun.
  const before = bestBefore?.best ?? undefined;
  useEffect(() => {
    if (notTheirs) return;
    if (game.end) {
      keepShownResults({ kind: 'map', entry, id: resultId, game, owner, before });
    } else if (game.clock.kind !== 'idle') {
      dropShownResults();
    }
  }, [entry, resultId, game, owner, before, notTheirs]);

  // The clock, while it runs.
  const running = game.clock.kind === 'running';
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(clockNow()), TICK_MS);
    return () => clearInterval(timer);
  }, [running]);

  // The field keeps the focus (ADR 0044), without moving the page.
  useLayoutEffect(() => {
    fieldRef.current?.focus({ preventScroll: true });
  }, []);

  // A phone's keyboard: what is left above it, for the layout while typing.
  const sectionRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    const section = sectionRef.current;
    if (!viewport || !section) return;
    // The screen's full height at this width (a turned phone starts again).
    let tallest = { width: viewport.width, height: viewport.height };
    const measure = () => {
      section.style.setProperty('--fill-room', `${viewport.height}px`);
      // Where the visible part starts: Safari moves it down the page as the keyboard opens.
      section.style.setProperty('--fill-top', `${viewport.offsetTop}px`);
      if (viewport.width !== tallest.width) tallest = { width: viewport.width, height: 0 };
      tallest.height = Math.max(tallest.height, viewport.height);
      // The keyboard is open when it takes a good part of the screen. The field may have the
      // focus with it closed (a phone doesn't open it for focus the page gives, or it was put
      // away): then the page keeps its usual layout.
      setKeyboard(
        window.matchMedia?.(PHONE).matches === true && viewport.height < tallest.height * 0.8,
      );
    };
    measure();
    viewport.addEventListener('resize', measure);
    viewport.addEventListener('scroll', measure);
    return () => {
      viewport.removeEventListener('resize', measure);
      viewport.removeEventListener('scroll', measure);
    };
  }, []);

  const nameOf = (country: Country) => country.name;

  /** Says that `value` is close to a country still to find, but not which. */
  const hintClose = (value: string) => {
    if (gameRef.current.end) return;
    if (readClose(gameRef.current, index, value)?.typed.kind !== 'found') return;
    setMessage({ kind: 'close', name: '', key: keyRef.current++ });
  };

  /**
   * Acts on `value` if it names something; true when the field is to be emptied. `enter`: a
   * close spelling gets the right one, which the player fills in with Tab or types (issue
   * #138): it never counts by itself, or they wouldn't see how it is spelled.
   */
  const act = (value: string, final: boolean, enter = false): boolean => {
    const current = gameRef.current;
    if (current.end) return false;
    let typed = readTyped(current, index, value, final);
    if (typed.kind === 'none' && enter) {
      const close = readClose(current, index, value);
      if (close?.typed.kind === 'found') {
        setMessage({ kind: 'spelling', name: close.spelling, key: keyRef.current++ });
        return false;
      }
      if (close) typed = close.typed;
    }
    if (typed.kind === 'none') {
      // After a pause: Enter gives the spelling.
      if (!final) waitRef.current = setTimeout(() => hintClose(value), HINT_MS);
      return false;
    }
    if (typed.kind === 'wait') {
      // Counts after a pause, unless more is typed (ADR 0044).
      waitRef.current = setTimeout(() => {
        if (act(value, true)) setText('');
      }, WAIT_MS);
      return false;
    }
    const key = keyRef.current++;
    const { country } = typed;
    if (typed.kind === 'found') {
      setGame(addFound(current, country.id, clockNow()));
      setLatest({ id: country.id, key });
      setPulse(undefined);
    } else if (typed.kind === 'already') {
      setPulse({ id: country.id, key });
    }
    setMessage({ kind: typed.kind, name: nameOf(country), key });
    return true;
  };

  const handleChange = (value: string) => {
    clearTimeout(waitRef.current);
    // About the text as it was.
    if (message?.kind === 'close' || message?.kind === 'spelling') setMessage(null);
    const clipped = clipTyped(value);
    // The clock starts at the first letter of a new game.
    if (clipped.trim() !== '' && gameRef.current.clock.kind === 'idle') {
      setGame(startClock(gameRef.current, clockNow()));
      setNow(clockNow());
    }
    setText(act(clipped, false) ? '' : clipped);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    clearTimeout(waitRef.current);
    if (act(text, true, true)) setText('');
  };

  /** Puts the right spelling in the field; it counts on Enter. */
  const fillIn = (spelling: string) => {
    clearTimeout(waitRef.current);
    setText(spelling);
    fieldRef.current?.focus({ preventScroll: true });
  };
  const handleKeyDown = (event: KeyboardEvent) => {
    if (message?.kind !== 'spelling' || text === message.name) return;
    if (event.key !== 'Tab' || event.shiftKey) return;
    event.preventDefault();
    fillIn(message.name);
  };

  /**
   * Dragging or clicking the map, its buttons or the column leaves the focus in the field, so
   * the player types on (issue #138). A finger too: after a tap the browser sends a mousedown,
   * which would close the keyboard. Never gives focus, so a keyboard put away stays away.
   */
  const keepFocus = (event: MouseEvent) => {
    if (gameRef.current.end) return;
    const own = (event.target as Element).closest('.fill-form, .fill-actions');
    if (!own) event.preventDefault();
  };

  const giveUp = () => {
    clearTimeout(waitRef.current);
    setAskingGiveUp(false);
    setGame(finish(gameRef.current, 'gave-up', clockNow()));
  };
  // Asking once more: focus on "Keep going", the safe answer.
  useEffect(() => {
    if (askingGiveUp) keepGoingRef.current?.focus({ preventScroll: true });
  }, [askingGiveUp]);
  const keepGoing = () => {
    setAskingGiveUp(false);
    fieldRef.current?.focus({ preventScroll: true });
  };

  const ended = game.end !== undefined;
  const startPage = { pathname: `/games/${fillIdOf(settings)}`, search: fillSearchFor(settings) };
  const ownerLeft = useOwnerLeft(owner);
  const ms = ended ? playingMs(game, 0) : playingMs(game, now);
  const foundCount = game.found.length;
  const found = useMemo(() => game.found.map((f) => f.id), [game.found]);
  const isWorld = settings.region === null && !areas;
  const regions = useMemo<RegionFound[]>(
    () =>
      REGIONS.map(({ name, label }) => ({
        name,
        label,
        found: found.filter((id) => data.countriesById.get(id)?.region === name),
        total: area.filter((c) => c.region === name).length,
      })),
    [found, area, data.countriesById],
  );

  const mapRef = useRef<FillMapHandle>(null);
  const pointOnMap = useCallback((id: string | undefined) => mapRef.current?.point(id), []);
  const nameToShow = useCallback(
    (id: string) => (areaIds.has(id) ? data.countriesById.get(id)?.name : undefined),
    [areaIds, data.countriesById],
  );
  const regionOf = useCallback(
    (id: string) => data.countriesById.get(id)?.region,
    [data.countriesById],
  );

  const messageText = message && messageFor(message, settings);
  const [picked, setPicked] = useState<(MapMark & { name: string }) | undefined>();
  const missed = useMemo(
    () => (ended ? area.filter((c) => !found.includes(c.id)).map((c) => c.id) : undefined),
    [ended, area, found],
  );
  const pick = (id: string) => {
    const country = data.countriesById.get(id);
    if (country) setPicked({ id, name: country.name, key: keyRef.current++ });
  };

  const typing = focused && keyboard && !ended;
  const worldFlags = (
    <WorldFlags regions={regions} slim={typing} nameOf={nameToShow} onPoint={pointOnMap} />
  );

  const classes = [
    'fill-game',
    isWorld ? 'fill-game--world' : 'fill-game--region',
    ended ? 'fill-game--end' : 'fill-game--playing',
    typing ? 'fill-game--typing' : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (ownerLeft && !ended) return <Navigate to={startPage} replace />;
  return (
    // Capture: d3-zoom stops the event at the map.
    <div ref={sectionRef} className={classes} onMouseDownCapture={keepFocus}>
      <header className="fill-head">
        <h1 className="fill-title">{FILL_TITLE}</h1>
        <p className="fill-area note">{fillAreaLabel(settings)}</p>
        {/* The map is kept, and the start page offers to go on with it (ADR 0052). */}
        {!ended && (
          <Link to={startPage} className="fill-leave">
            Leave map
          </Link>
        )}
      </header>
      <div className="fill-score">
        <p className="fill-count figure">
          <span className="fill-count-n">{foundCount}</span>
          <span className="fill-count-of">
            <span className="fill-count-wide"> of </span>
            <span className="fill-count-narrow" aria-hidden="true">
              /
            </span>
            {game.total}
          </span>
        </p>
        {/* Ticking, so hidden from screen readers: the end's heading has the time. */}
        <p className="fill-clock figure" aria-hidden="true">
          {formatFillClock(ms)}
        </p>
      </div>
      {!ended && (
        <>
          <form className="fill-form" onSubmit={handleSubmit}>
            <label htmlFor={fieldId} className="visually-hidden">
              Type a {words.one}
            </label>
            <input
              ref={fieldRef}
              id={fieldId}
              className="fill-field"
              type="text"
              placeholder={`Type a ${words.one}`}
              value={text}
              onChange={(event) => handleChange(event.target.value)}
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
          {/* The one live region (ADR 0047): each country found with the count. */}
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
                  onClick={() => fillIn(message.name)}
                >
                  {message.name}
                </button>
                <span className="fill-spelling-keys">. Press Tab, then Enter</span>
              </span>
            )}
            {messageText && (
              <span key={message.key} className={`fill-message-text fill-message--${message.kind}`}>
                {messageText}
                {message.kind === 'found' && (
                  <span className="visually-hidden">
                    . {foundCount} of {game.total}.
                  </span>
                )}
              </span>
            )}
          </p>
          {isWorld ? (
            worldFlags
          ) : areas ? (
            <FoundNames found={found} nameOf={nameToShow} what={words.many} />
          ) : (
            <FlagPanel found={found} total={game.total} nameOf={nameToShow} onPoint={pointOnMap} />
          )}
          <div className="fill-actions">
            {askingGiveUp ? (
              <div className="fill-give-up-ask">
                <span>Give up?</span>
                <button type="button" className="button" onClick={giveUp}>
                  Yes
                </button>
                <button ref={keepGoingRef} type="button" className="button" onClick={keepGoing}>
                  Keep going
                </button>
              </div>
            ) : (
              <button
                ref={giveUpRef}
                type="button"
                className="button fill-give-up"
                onClick={() => setAskingGiveUp(true)}
              >
                Give up
              </button>
            )}
          </div>
        </>
      )}
      {ended && (
        <FillEnd
          note={
            <>
              <BestLines game={game} before={bestBefore?.best ?? null} saved={saved} />
              <FillSaveNote
                resultId={resultId}
                game={game}
                ready={bestBefore !== undefined && !notTheirs}
                onSaved={onSaved}
                saved={shown?.saved}
                owner={owner}
              />
            </>
          }
          game={game}
          data={data}
          settings={settings}
          missed={missed ?? []}
          regions={regions}
          worldFlags={worldFlags}
          onPick={pick}
          onPlayAgain={onPlayAgain}
        />
      )}
      <DegreeFrame className="fill-frame">
        <MapPanels data={data} world={world}>
          {(map, boxed) => (
            <FillMap
              world={map}
              fixed={boxed}
              lettered={areas !== undefined}
              area={areaIds}
              region={settings.region ?? undefined}
              regionOf={regionOf}
              nameOf={nameToShow}
              handleRef={boxed ? undefined : mapRef}
              tintOf={tintOf}
              found={found}
              latest={ended ? undefined : latest}
              pulse={ended ? undefined : pulse}
              hard={settings.hard}
              missed={missed}
              picked={picked}
              onPick={ended ? pick : undefined}
              homeArea={settings.region ? findRegionByName(settings.region)?.frame : undefined}
              label={
                boxed
                  ? 'More of your map'
                  : `Your map: ${foundCount} of ${game.total} ${words.many}`
              }
            />
          )}
        </MapPanels>
      </DegreeFrame>
    </div>
  );
}

/**
 * The player's best under the result (ADR 0044): "New best" once a better game is saved, "The
 * whole map. 21 more than your best before.", or "Your best: 176 in 16:20".
 */
function BestLines({
  game,
  before,
  saved,
}: {
  game: FillGame;
  before: SavedFill | null;
  saved: boolean;
}) {
  const result = { found: game.found.length, total: game.total, durationMs: durationOf(game) };
  const isNew = saved && before !== null && isBetterFill(result, before);
  const full = game.end === 'full';
  const more = before !== null && result.found > before.found ? result.found - before.found : 0;
  return (
    <>
      {isNew && (
        <p className="fill-new-best">
          <strong>New best</strong>
        </p>
      )}
      {full && (
        // A rubber stamp, as for the site's other good news (ADR 0018).
        <p className="stamp-note fill-full" data-stamp="Map complete">
          <span className="note">
            The whole map: all {game.total} {areaName(game)}.
            {more > 0 && ` ${more} more than your best before.`}
          </span>
        </p>
      )}
      {!isNew && !full && before !== null && (
        <p className="fill-best note">
          Your best:{' '}
          <strong>
            {before.found} in {formatFillClock(before.durationMs)}
          </strong>
        </p>
      )}
    </>
  );
}

/** "countries", or "countries of Oceania"; "counties". */
function areaName({ region, country }: FillSettings): string {
  if (country) return AREA_WORDS[country].many;
  const label = region && (findRegionByName(region)?.label ?? region);
  return label ? `countries of ${label}` : 'countries';
}

/** "✓ Norway", "You already have Norway", "Greenland is a territory". */
function messageFor(message: NonNullable<Message>, settings: FillSettings): string {
  switch (message.kind) {
    case 'found':
      return `✓ ${message.name}`;
    case 'already':
      return `You already have ${message.name}`;
    case 'territory':
      return `${message.name} is a territory`;
    case 'close':
      return 'Nearly right: press Enter for the spelling';
    case 'spelling':
      return ''; // Drawn with its button.
    case 'elsewhere': {
      const region = findRegionByName(settings.region ?? '')?.label ?? settings.region;
      return `${message.name} isn’t in ${region}`;
    }
  }
}

export default FillPlay;
