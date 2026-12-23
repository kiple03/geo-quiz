import {
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { useAuth } from '../../auth/authContext';
import { authLinkState } from '../../auth/returnTo';
import { motionEnabled } from '../../settings/motion';
import { introLayout, type Box, type IntroLayout, type IntroPart } from './introLayout';
import { IntroContext } from './introState';
import './Intro.css';

interface Step {
  part: IntroPart;
  title: string;
  text: string;
}

const STEPS: readonly Step[] = [
  {
    part: 'region',
    title: 'Pick a region',
    text: 'Play the whole world, or just one part of it. The globe turns to your choice.',
  },
  {
    part: 'games',
    title: 'Pick a game',
    text: 'Find countries on the map, fill it in from memory, or guess capitals and flags.',
  },
  {
    part: 'header',
    title: 'Good to know',
    text: 'The compass opens the settings. The folded map shows this again.',
  },
];

/** The last card for a player who isn't logged in (ADR 0058). */
const KEEP_SCORES: Step = {
  part: 'header',
  title: 'Keep your scores',
  text: 'Log in to save your rounds, get on the leaderboards and fill a globe of your own. You can also play without.',
};

interface IntroProps {
  onClose: () => void;
}

/**
 * The home page's intro (ADR 0051): the page is shaded but for the part a step is about,
 * with a card beside it. The lit part works meanwhile (a region can be picked, a game
 * opened); the rest of the page is `inert`, but for the header's folded map, which closes it
 * (ADR 0058). So do "Skip" and Escape. Logged out, the last card offers to log in.
 */
function Intro({ onClose }: IntroProps) {
  const [step, setStep] = useState(0);
  const [layout, setLayout] = useState<IntroLayout | null>(null);
  const { state: auth } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { setClose } = useContext(IntroContext);
  // Where the focus was as the intro opened (the header's folded map), to give it back.
  const [opener] = useState(() => document.activeElement);
  const root = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  // Where the step scrolls the page to: read after the layout effect that finds it.
  const scrollTop = useRef(0);
  const release = useRef<() => void>(undefined);
  const id = useId();
  const last = step === STEPS.length - 1;
  const offerLogin = last && auth.status === 'anonymous';
  const { part, title, text } = offerLogin ? KEEP_SCORES : STEPS[step];

  // Before the paint, so a step never shows with the last one's light.
  useLayoutEffect(() => {
    const lit = document.querySelector<HTMLElement>(`[data-intro="${part}"]`);
    if (!lit || !root.current) return;
    const button = document.querySelector('.header-intro');
    release.current = leaveOnly([lit, root.current, ...(button ? [button] : [])]);
    // What hangs out of it (the book's ribbon, the folded map in the corner) is lit too, and may come later than the book.
    const measure = () => {
      const box = boxAround([lit, ...lit.querySelectorAll('[data-intro-with]')]);
      // Closer round what hangs out: the next heading is just below it.
      const out = lit.getBoundingClientRect().bottom + window.scrollY;
      box.height = Math.max(out - box.top, box.height - 6);
      const show = lit.querySelector('[data-intro-show]');
      const page = document.documentElement;
      const now = introLayout(
        part,
        box,
        { width: card.current?.offsetWidth ?? 0, height: card.current?.offsetHeight ?? 0 },
        { width: page.clientWidth, height: page.clientHeight },
        show ? boxAround([show]) : undefined,
      );
      setLayout(now);
      return now;
    };
    scrollTop.current = measure().scrollTop;
    // The page may still grow (fonts, pictures), and the window change.
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    for (const element of [lit, document.body, card.current]) {
      if (element) observer?.observe(element);
    }
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      release.current?.();
    };
    // The session brings the book's ribbon and the account links.
  }, [part, auth.status]);

  // After the page's own scrolling to the top (pageScroll).
  useEffect(() => {
    // jsdom has no scrollTo.
    document.documentElement.scrollTo?.({
      top: scrollTop.current,
      behavior: motionEnabled() ? 'smooth' : 'auto',
    });
    // The card first, so it is read out; then the button, so Enter goes on.
    (step === 0 ? card : next).current?.focus({ preventScroll: true });
  }, [step]);

  const close = () => {
    // The page can take the focus again only once it isn't inert.
    release.current?.();
    if (opener instanceof HTMLElement && opener !== document.body) {
      opener.focus({ preventScroll: true });
    }
    onClose();
  };
  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape') close();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onEscape(event);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, []);

  // The header's folded map closes it too.
  const onHeaderPress = useEffectEvent(() => close());
  useEffect(() => {
    setClose(() => onHeaderPress());
    return () => setClose(null);
  }, [setClose]);

  const pinned = layout !== null && 'pinned' in layout.card;
  return createPortal(
    <div ref={root} className="intro">
      {layout && (
        <div className="intro-light" style={layout.lit} aria-hidden="true">
          <svg focusable="false">
            <rect width="100%" height="100%" />
          </svg>
        </div>
      )}
      <div
        // A new card per step: it fades in, and screen readers read it as a new dialog.
        key={part}
        ref={card}
        className={pinned ? 'intro-card intro-card--pinned' : 'intro-card'}
        style={
          layout
            ? { left: layout.card.left, top: 'top' in layout.card ? layout.card.top : undefined }
            : undefined
        }
        role="dialog"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-text`}
        tabIndex={-1}
      >
        <div className="intro-steps" aria-hidden="true">
          {STEPS.map((s, i) => (
            <span key={s.part} className={i <= step ? 'is-done' : undefined} />
          ))}
        </div>
        {step === 0 && <p className="intro-welcome note">Welcome to Paper Globe</p>}
        <h2 id={`${id}-title`}>{title}</h2>
        <p id={`${id}-text`}>
          {text}
          <span className="visually-hidden">
            {' '}
            Step {step + 1} of {STEPS.length}.
          </span>
        </p>
        <div className="intro-actions">
          <button
            ref={next}
            type="button"
            className="button button--primary"
            onClick={() => (last ? close() : setStep(step + 1))}
          >
            {last ? 'Start exploring' : 'Next'}
          </button>
          {offerLogin && (
            <button
              type="button"
              className="button"
              onClick={() => navigate('/login', { state: authLinkState(location) })}
            >
              Log in
            </button>
          )}
          {!last && (
            <button type="button" className="intro-skip" onClick={close}>
              Skip
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** The box round all of these, in page px. */
function boxAround(elements: Element[]): Box {
  const boxes = elements.map((element) => element.getBoundingClientRect());
  const left = Math.min(...boxes.map((box) => box.left));
  const top = Math.min(...boxes.map((box) => box.top));
  return {
    left: left + window.scrollX,
    top: top + window.scrollY,
    width: Math.max(...boxes.map((box) => box.right)) - left,
    height: Math.max(...boxes.map((box) => box.bottom)) - top,
  };
}

/**
 * Makes the whole page `inert` but for `kept`. Returns the way back, which leaves alone what
 * was inert already.
 */
function leaveOnly(kept: readonly Element[]): () => void {
  const made: Element[] = [];
  const shut = (parent: Element) => {
    for (const child of parent.children) {
      if (kept.includes(child) || child.hasAttribute('inert')) continue;
      if (kept.some((element) => child.contains(element))) {
        shut(child);
      } else {
        child.setAttribute('inert', '');
        made.push(child);
      }
    }
  };
  shut(document.body);
  return () => {
    for (const element of made.splice(0)) element.removeAttribute('inert');
  };
}

export default Intro;
