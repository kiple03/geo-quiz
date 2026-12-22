import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motionEnabled } from '../../settings/motion';
import { introLayout, type IntroLayout, type IntroPart } from './introLayout';
import './Intro.css';

const STEPS: readonly { part: IntroPart; title: string; text: string }[] = [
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
    text: 'The compass opens the settings. The question mark shows this again.',
  },
];

interface IntroProps {
  onClose: () => void;
}

/**
 * The home page's intro (ADR 0051): the page is shaded but for the part a step is about,
 * with a card beside it. The lit part works meanwhile (a region can be picked, a game
 * opened); the rest of the page is `inert`. "Skip" and Escape end it.
 */
function Intro({ onClose }: IntroProps) {
  const [step, setStep] = useState(0);
  const [layout, setLayout] = useState<IntroLayout | null>(null);
  // Where the focus was as the intro opened (the header's "?"), to give it back.
  const [opener] = useState(() => document.activeElement);
  const root = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  // Where the step scrolls the page to: read after the layout effect that finds it.
  const scrollTop = useRef(0);
  const release = useRef<() => void>(undefined);
  const id = useId();
  const { part, title, text } = STEPS[step];
  const last = step === STEPS.length - 1;

  // Before the paint, so a step never shows with the last one's light.
  useLayoutEffect(() => {
    const lit = document.querySelector<HTMLElement>(`[data-intro="${part}"]`);
    if (!lit || !root.current) return;
    release.current = leaveOnly(lit, root.current);
    const measure = () => {
      const box = lit.getBoundingClientRect();
      const page = document.documentElement;
      const now = introLayout(
        part,
        {
          left: box.left + window.scrollX,
          top: box.top + window.scrollY,
          width: box.width,
          height: box.height,
        },
        { width: card.current?.offsetWidth ?? 0, height: card.current?.offsetHeight ?? 0 },
        { width: page.clientWidth, height: page.clientHeight },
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
  }, [part]);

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

/**
 * Makes the whole page `inert` but for `lit` and `keep` (a child of the body). Returns the
 * way back, which leaves alone what was inert already.
 */
function leaveOnly(lit: Element, keep: Element): () => void {
  const made: Element[] = [];
  for (let element = lit; element !== document.body;) {
    const parent = element.parentElement;
    if (!parent) break;
    for (const sibling of parent.children) {
      if (sibling === element || sibling === keep || sibling.hasAttribute('inert')) continue;
      sibling.setAttribute('inert', '');
      made.push(sibling);
    }
    element = parent;
  }
  return () => {
    for (const element of made.splice(0)) element.removeAttribute('inert');
  };
}

export default Intro;
