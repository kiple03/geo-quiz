import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { Link, useNavigate } from 'react-router';
import { scrollToTop } from '../../app/pageScroll';
import { letterOf, type Letter } from '../../data/letters';
import { requireDataset, type GameData } from '../../data/load';
import CornerGlobe from '../../ui/CornerGlobe';
import DegreeFrame from '../../ui/DegreeFrame';
import { useNarrow } from '../../ui/useNarrow';
import ScaleBar, { type ScaleSegment } from '../../ui/ScaleBar';
import { WAIT_MS } from '../fill/fillGame';
import { clipTyped, TYPED_MAX_LENGTH } from '../typing/typedKey';
import PrintedGlobe, { type PrintedGlobeHandle } from './globe/PrintedGlobe';
import { endLetterGame, keepLetterGame, keptLetterGame } from './keptLetters';
import LetterGlobe from './LetterGlobe';
import { letterInk } from './letterInks';
import { COLLECTION_PATH, letterLink, LETTERS_TITLE } from './letterGames';
import {
  addCountry,
  letterNames,
  readCloseLetter,
  readLetter,
  type LetterGame,
} from './letterGame';
import LetterPlaces from './LetterPlaces';
import { useLeaveGuard } from './useLeaveGuard';
import { nextLetter, type LetterResults } from './useLetterResults';

interface LetterPlayProps {
  data: GameData;
  letters: readonly Letter[];
  letter: Letter;
  results: LetterResults;
  /** The logged-in player, if known. */
  player: string | undefined;
  /** So many countries of a letter are found now. */
  onFound: (letter: string, found: number) => void;
  /** A letter ended, all found or given up. */
  onFinished: () => void;
  /** The page is left. */
  onLeft: () => void;
}

/** The line under the field. */
type Message =
  | { kind: 'found' | 'already' | 'territory'; name: string }
  | { kind: 'elsewhere'; name: string; letter: string }
  | { kind: 'spelling'; name: string }
  | null;

/** What the page shows; another letter, or the same one again, starts it anew. */
interface Playing {
  game: LetterGame;
  /** Asking, what was missed, or the letter collected. */
  view: 'play' | 'missed' | 'collected';
  /** Collected just now: it is printed in sight. */
  pressed: boolean;
  /** A collected letter doesn't say which its countries are until asked. */
  shown: boolean;
  /** The country with a ring round it: the last found, or the one looked at. */
  ringed: string | null;
  text: string;
  /** The text is a name, but a longer one may begin with it. */
  waits: boolean;
  message: Message;
  asking: 'give-up' | 'leave' | null;
}

const start = (letter: string, found: readonly string[], collected: boolean): Playing => ({
  game: { letter, found },
  view: collected ? 'collected' : 'play',
  pressed: false,
  shown: false,
  ringed: found.at(-1) ?? null,
  text: '',
  waits: false,
  message: null,
  asking: null,
});

/** After the last country the globe turns to it first, then the letter is printed, ms. */
const PRINT_MS = 1500;
/** One column (LetterScreen.css). */
const ONE_COLUMN = '(max-width: 56rem)';

/** A letter with few countries has room for larger flags (LetterScreen.css). */
const sizeFor = (countries: number) => [2, 4, 12, 18].find((most) => countries <= most) ?? 26;

/**
 * One letter of A to Z (ADR 0077): the player types every country that begins with it. In one go: it
 * isn't kept for later, only how many were found. The globe stays while everything else changes.
 */
function LetterPlay(props: LetterPlayProps) {
  const { data, letters, letter, results, player, onFound, onFinished, onLeft } = props;
  const navigate = useNavigate();
  const oneColumn = useNarrow(ONE_COLUMN);
  const { countries } = letter;
  const total = countries.length;
  const names = useMemo(() => letterNames(data.countries, letter), [data.countries, letter]);
  const begin = () => {
    // Left by a reload: it goes on.
    const kept = keptLetterGame(letter.letter, player).filter((id) => names.area.has(id));
    const goesOn = kept.length > 0 && kept.length < total;
    const collected = results.get(letter.letter)?.collected === true;
    return start(letter.letter, goesOn ? kept : [], collected && !goesOn);
  };
  const [playing, setPlaying] = useState(begin);
  let current = playing;
  if (playing.game.letter !== letter.letter) {
    current = begin();
    setPlaying(current);
  }
  const { game, view, pressed, shown, ringed, text, waits, message, asking } = current;
  const change = (part: Partial<Playing>) => setPlaying((now) => ({ ...now, ...part }));
  const found = game.found;

  const headRef = useRef<HTMLParagraphElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const windowRef = useRef<HTMLDivElement>(null);
  const globeRef = useRef<PrintedGlobeHandle>(null);

  // For a reload. A letter that ended, or was left, doesn't go on.
  useEffect(() => {
    if (view === 'play' && !game.end) keepLetterGame(game, player);
    else endLetterGame(game.letter);
  }, [game, view, player]);
  const left = useEffectEvent(() => {
    endLetterGame(letter.letter);
    onLeft();
  });
  useEffect(() => () => left(), []);

  const { stay, leave } = useLeaveGuard(view === 'play' && !game.end && found.length > 0, () =>
    change({ asking: 'leave' }),
  );

  // The field has the focus while asking; at the end the focus goes to what is said there.
  const focusField = () => fieldRef.current?.focus({ preventScroll: true });
  useLayoutEffect(() => {
    if (view === 'play') focusField();
  }, [view, letter]);
  const hasEnded = useRef(false);
  useEffect(() => {
    if (view !== 'play' && hasEnded.current) headRef.current?.focus({ preventScroll: true });
    hasEnded.current = view === 'play';
  }, [view, letter]);

  // The last one: a moment later the letter is printed.
  const isFull = view === 'play' && game.end === 'full';
  useEffect(() => {
    if (!isFull) return;
    const timer = setTimeout(() => {
      setPlaying((now) => ({ ...now, view: 'collected', pressed: true, shown: true }));
      scrollToTop();
    }, PRINT_MS);
    return () => clearTimeout(timer);
  }, [isFull]);

  // A phone's keyboard: the globe and the field stay in sight above it.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    let tallest = viewport.height;
    const fit = () => {
      tallest = Math.max(tallest, viewport.height);
      const form = formRef.current;
      if (viewport.height > tallest * 0.8 || !form?.contains(document.activeElement)) return;
      const { offsetTop, height } = viewport;
      const top = windowRef.current!.getBoundingClientRect().top - offsetTop - 8;
      const bottom = form.getBoundingClientRect().bottom - offsetTop - height + 4;
      // The globe from its top, but never without the line under the field.
      window.scrollBy({ top: Math.max(top, bottom) });
    };
    viewport.addEventListener('resize', fit);
    return () => viewport.removeEventListener('resize', fit);
  }, []);

  /** Acts on `value` if it names something; `final`: Enter, or the pause after a name that waits. */
  const read = (value: string, final: boolean, enter = false) => {
    const typed = readLetter(game, names, value, final);
    if (typed.kind === 'none') {
      const close = enter ? readCloseLetter(game, names, value) : undefined;
      change({
        text: value,
        waits: false,
        message: close ? { kind: 'spelling', name: close.spelling } : null,
      });
      return;
    }
    if (typed.kind === 'wait') {
      change({ text: value, message: null, waits: true });
      return;
    }
    const { id, name } = typed.country;
    if (typed.kind === 'elsewhere') {
      change({
        text: '',
        waits: false,
        message: { kind: 'elsewhere', name, letter: letterOf(typed.country) },
      });
      return;
    }
    if (typed.kind !== 'found') {
      change({ text: '', waits: false, message: { kind: typed.kind, name } });
      return;
    }
    const next = addCountry(game, id, total);
    change({ game: next, ringed: id, text: '', waits: false, message: { kind: 'found', name } });
    onFound(letter.letter, next.found.length);
    if (next.end) onFinished();
    globeRef.current?.turnTo(id);
  };
  const readLater = useEffectEvent(() => read(text, true));
  useEffect(() => {
    if (!waits) return;
    const timer = setTimeout(() => readLater(), WAIT_MS);
    return () => clearTimeout(timer);
  }, [waits, text]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (text) read(text, true, true);
  };
  const handleKeyDown = (event: KeyboardEvent) => {
    if (message?.kind !== 'spelling' || event.key !== 'Tab' || event.shiftKey) return;
    event.preventDefault();
    read(message.name, true);
  };

  const keepGoing = () => {
    if (asking === 'leave') stay();
    change({ asking: null });
    focusField();
  };
  const giveUp = () => {
    change({
      game: { ...game, end: 'gave-up' },
      view: 'missed',
      asking: null,
      ringed: null,
      message: null,
      text: '',
      waits: false,
    });
    if (found.length > 0) onFinished();
    scrollToTop();
  };
  const again = () => {
    setPlaying(start(letter.letter, [], false));
    scrollToTop();
  };
  const playNext = (next: Letter) => {
    navigate(letterLink(next.letter), { replace: true });
    scrollToTop();
  };

  const look = (id: string) => {
    if (view !== 'play') {
      change({ ringed: id });
      if (oneColumn) windowRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    }
    globeRef.current?.turnTo(id);
  };

  const ink = letterInk(letter);
  const marks = useMemo(() => {
    if (view === 'collected') return shown ? countries.map(({ id }) => ({ id, ink })) : [];
    return countries
      .filter(({ id }) => view === 'missed' || found.includes(id))
      .map(({ id }) => (found.includes(id) ? { id, ink } : { id }));
  }, [view, shown, countries, found, ink]);
  const count = view === 'collected' ? total : found.length;
  const segments = countries.map((_, i): ScaleSegment => {
    if (i < count) return 'filled';
    if (view === 'missed') return 'wrong';
    return i === count ? 'current' : 'upcoming';
  });
  const next = nextLetter(letters, results, letter.index);
  const lose = found.length
    ? 'You can’t resume, but your result is saved.'
    : 'You can’t resume this round.';

  return (
    <>
      <div className="game-title-line">
        <h1>
          {LETTERS_TITLE}
          <span className="game-region"> · {letter.letter}</span>
        </h1>
        {view !== 'play' && (
          <Link to={COLLECTION_PATH} className="leave-round">
            All letters
          </Link>
        )}
      </div>
      <div className="round-card">
        <CornerGlobe />
        <div className={`round-card-body letter-play letter-play--${view}`}>
          <ScaleBar className="letter-scale" segments={segments} />
          <p ref={headRef} className="letter-ask" tabIndex={-1}>
            {view === 'collected' ? 'Every country starting with' : 'Countries starting with'}{' '}
            <b>{letter.letter}</b>
            <span className="letter-count">
              {count} of {total}
            </span>
          </p>
          <div ref={windowRef} className="letter-window">
            <DegreeFrame>
              <div className="letter-window-sea">
                <PrintedGlobe
                  ref={globeRef}
                  world={requireDataset(data, 'world')}
                  countries={data.countriesById}
                  marks={marks}
                  ringed={ringed}
                  names={!oneColumn}
                />
              </div>
            </DegreeFrame>
          </div>
          {view === 'play' && (
            <form ref={formRef} className="letter-form" onSubmit={handleSubmit}>
              <input
                ref={fieldRef}
                className="letter-field"
                type="text"
                aria-label={`Country starting with ${letter.letter}`}
                value={text}
                onChange={(event) => read(clipTyped(event.target.value), false)}
                onKeyDown={handleKeyDown}
                maxLength={TYPED_MAX_LENGTH}
                disabled={isFull}
                // The letters must be right, so the phone mustn't "correct" a name.
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="words"
                spellCheck={false}
                enterKeyHint="done"
              />
              <p
                className={`letter-message${message?.kind === 'found' ? ' letter-message--found' : ''}`}
                aria-live="polite"
              >
                <MessageText message={message} onSpelling={(name) => read(name, true)} />
                {message?.kind === 'found' && (
                  <span className="visually-hidden">
                    . {count} of {total}.
                  </span>
                )}
              </p>
            </form>
          )}
          {view === 'missed' && (
            <div className="letter-form">
              <button type="button" className="button button--map letter-main" onClick={again}>
                Play {letter.letter} again
              </button>
            </div>
          )}
          {view === 'collected' && (
            <div className="letter-form">
              <div className="letter-printed">
                <LetterGlobe
                  key={`${letter.letter}${pressed}`}
                  letter={letter}
                  land={requireDataset(data, 'letterArt').get(letter.letter)}
                  collected
                  pressed={pressed}
                />
              </div>
              {next ? (
                <button
                  type="button"
                  className="button button--map letter-main"
                  onClick={() => playNext(next)}
                >
                  Play {next.letter}
                </button>
              ) : (
                <Link className="button button--map letter-main" to={COLLECTION_PATH}>
                  See all letters
                </Link>
              )}
              <div className="letter-more">
                <button type="button" onClick={again}>
                  Play {letter.letter} again
                </button>
                <button
                  type="button"
                  aria-expanded={shown}
                  onClick={() => change({ shown: !shown, pressed: false, ringed: null })}
                >
                  {shown ? 'Hide' : 'Show'} countries
                </button>
              </div>
            </div>
          )}
          {(view !== 'collected' || shown) && (
            <LetterPlaces
              countries={countries}
              found={view === 'collected' ? null : found}
              missed={view === 'missed'}
              size={sizeFor(total)}
              onPick={look}
            />
          )}
          {view === 'play' && (
            <div className="letter-end">
              {asking === 'give-up' ? (
                <Ask
                  question="Give up?"
                  lose={lose}
                  yes="Give up"
                  onYes={giveUp}
                  onNo={keepGoing}
                />
              ) : (
                <button
                  type="button"
                  className="button button--primary"
                  disabled={isFull}
                  onClick={() => change({ asking: 'give-up' })}
                >
                  Give up
                </button>
              )}
            </div>
          )}
        </div>
        {asking === 'leave' && (
          <LeavePanel letter={letter.letter} lose={lose} onLeave={leave} onStay={keepGoing} />
        )}
      </div>
    </>
  );
}

function MessageText({
  message,
  onSpelling,
}: {
  message: Message;
  onSpelling: (name: string) => void;
}) {
  switch (message?.kind) {
    case undefined:
      return null;
    case 'found':
      return `✓ ${message.name}`;
    case 'already':
      return `You already have ${message.name}`;
    case 'territory':
      return `${message.name} is a territory`;
    case 'elsewhere':
      return `${message.name} is under ${message.letter}`;
    case 'spelling':
      return (
        <>
          <button
            type="button"
            // The focus stays in the field, or a phone's keyboard would close.
            onPointerDown={(event) => event.preventDefault()}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onSpelling(message.name)}
          >
            {message.name}
          </button>
          ?
        </>
      );
  }
}

/** Asked in the place of the button; the focus is on the safe answer. */
function Ask({
  question,
  lose,
  yes,
  onYes,
  onNo,
}: {
  question: string;
  lose: string;
  yes: string;
  onYes: () => void;
  onNo: () => void;
}) {
  const noRef = useRef<HTMLButtonElement>(null);
  useEffect(() => noRef.current?.focus({ preventScroll: true }), []);
  return (
    <>
      <p className="letter-end-ask" role="alert">
        <b>{question}</b> {lose}
      </p>
      <button type="button" className="button" onClick={onYes}>
        {yes}
      </button>
      <button ref={noRef} type="button" className="button" onClick={onNo}>
        Keep going
      </button>
    </>
  );
}

/** Over the card when the player goes elsewhere: a letter is played in one go. */
function LeavePanel({
  letter,
  lose,
  onLeave,
  onStay,
}: {
  letter: string;
  lose: string;
  onLeave: () => void;
  onStay: () => void;
}) {
  const stayRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    stayRef.current?.focus({ preventScroll: true });
    // jsdom has no scrollIntoView.
    panelRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, []);
  return (
    <div
      className="letter-leave"
      role="alertdialog"
      aria-labelledby="letter-leave-title"
      aria-describedby="letter-leave-text"
      onKeyDown={(event) => event.key === 'Escape' && onStay()}
    >
      <div ref={panelRef} className="letter-leave-panel">
        <h2 id="letter-leave-title">Leave {letter}?</h2>
        <p id="letter-leave-text">{lose}</p>
        <div className="letter-leave-buttons">
          <button ref={stayRef} type="button" className="button button--primary" onClick={onStay}>
            Keep going
          </button>
          <button type="button" className="button" onClick={onLeave}>
            Leave
          </button>
        </div>
      </div>
    </div>
  );
}

export default LetterPlay;
