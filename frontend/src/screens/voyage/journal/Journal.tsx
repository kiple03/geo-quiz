import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import type { VoyageDay } from '../../../data/voyage';
import { motionEnabled } from '../../../settings/motion';
import {
  SHUT_LANDS_MS,
  STRIPS,
  Stage,
  fly,
  part,
  shadowAt,
  toolAt,
  turnBook,
  turnPage,
} from './bookMotion';
import buckleUrl from './buckle.webp';
import coverUrl from './cover.webp';
import handStampUrl from './hand-stamp.webp';
import './Journal.css';
import JournalPage, { type JournalContent } from './JournalPage';
import {
  PAGE_HEIGHT,
  PAGE_WIDTH,
  lineTo,
  monthOfWeek,
  monthsOf,
  slotOf,
  weekOf,
  type Half,
  type Spread,
} from './layout';
import openUrl from './open.webp';
import { journalReady } from './pictures';
import smallBookUrl from './small-book.svg';
import strapOverUrl from './strap-over.webp';
import strapUnderUrl from './strap-under.webp';

/** How long a new stamp is looked at before the book shuts. */
const LOOK_MS = 2500;
/** A finger that moved less than this pressed, and didn't swipe (px). */
const SWIPE = 40;

interface JournalProps {
  content: JournalContent;
  /** The small book it flies out of, and back into. */
  button: RefObject<HTMLElement | null>;
  /**
   * The last day's stamp is still to be pressed: the book opens on it, the player presses,
   * and it shuts by itself. Otherwise it opens on the months, to look through.
   */
  pressing?: boolean;
  /** The button is the shut book itself, not a small drawing that turns into it. */
  fromCover?: boolean;
  /** The book is on its way back to its button. */
  onLeaving?: () => void;
  onClosed: () => void;
}

/** A page in the air: what is on its front (it lies on the lower page) and on its back. */
interface Leaf {
  front: Spread | null;
  back: Spread | null;
}

/** What lies where: null is an empty page, or no leaf in the air. */
interface Pages {
  top: Spread | null;
  low: Spread;
  one: Leaf | null;
  two: Leaf | null;
}

/** Between the cover and the pages it opens on, two leaves bend over. */
const inTheAir = (spread: Spread): Pages => ({
  top: null,
  low: spread,
  one: { front: null, back: null },
  two: { front: null, back: spread },
});
const lying = (spread: Spread): Pages => ({ top: spread, low: spread, one: null, two: null });

/** The small drawing gives way to the painted book while still small: larger, both globes show. */
const FADE_MS = 120;

type Step = 'moving' | 'reading' | 'ready' | 'pressed';

/**
 * The player's travel journal, a leather book over the whole screen. Its movements are in
 * `bookMotion`; what lies on its pages in `JournalPage`.
 */
function Journal({
  content,
  button,
  pressing = false,
  fromCover = false,
  onLeaving,
  onClosed,
}: JournalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bookRef = useRef<HTMLDivElement>(null);
  const pressRef = useRef<HTMLButtonElement>(null);
  const today = content.days.length - 1;
  const months = useMemo(() => monthsOf(content.voyage), [content.voyage]);
  const first = pressing ? weekOf(today) : 'months';
  const [pages, setPages] = useState<Pages>(() => inTheAir(first));
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>('moving');
  const [leaving, setLeaving] = useState(false);
  /** The week last opened. */
  const [lastRead, setLastRead] = useState(0);
  const [zoomed, setZoomed] = useState<VoyageDay | null>(null);
  const zoomedFrom = useRef<Element | null>(null);
  const stageRef = useRef<Stage | null>(null);
  const pressed = useRef<(() => void) | null>(null);
  const shutting = useRef(false);

  // Always the newest, for the one effect that plays the whole visit.
  const callbacks = useRef({ onLeaving, onClosed });
  useEffect(() => {
    callbacks.current = { onLeaving, onClosed };
  });

  /** Before today's stamp is pressed the pages don't have it. */
  const inked = !pressing || step === 'pressed';
  const shown = useMemo(
    () => (inked ? content : { ...content, days: content.days.slice(0, -1) }),
    [content, inked],
  );
  // The days missed just before today roll in as storms.
  const lastTravelled = content.days.findLastIndex((day, i) => i < today && !day.missed);
  const stormsFrom = pressing ? lastTravelled + 1 : undefined;

  const shut = async () => {
    const [stage, book, dialog, from] = [
      stageRef.current,
      bookRef.current,
      dialogRef.current,
      button.current,
    ];
    if (!stage || !book || !dialog || !from || shutting.current) return;
    shutting.current = true;
    flushSync(() => {
      setZoomed(null);
      setLeaving(true);
      setStep((now) => (now === 'pressed' ? now : 'moving'));
      setPages(({ low }) => inTheAir(low));
    });
    stage.play(
      part(book, 'jolt'),
      [
        { transform: 'none' },
        { transform: 'translateY(5px) scale(.985)', offset: 0.3 },
        { transform: 'none' },
      ],
      240,
      'ease-out',
      SHUT_LANDS_MS,
    );
    await turnBook(stage, book, true);
    if (stage.stopped) return;
    flushSync(() => setOpen(false));
    callbacks.current.onLeaving?.();
    stage.play(part(dialog, 'dim'), [{ opacity: 1 }, { opacity: 0 }], 520);
    stage.play(part(book, 'small'), [{ opacity: 0 }, { opacity: 1 }], FADE_MS, 'linear', 430);
    await fly(stage, book, from, true);
    if (stage.stopped) return;
    from.style.visibility = '';
    dialog.close?.();
    if (motionEnabled()) {
      from.animate?.(
        [
          { transform: 'none' },
          { transform: 'scale(1.12, .9)' },
          { transform: 'scale(.97, 1.04)' },
          { transform: 'none' },
        ],
        { duration: 340, easing: 'ease-out' },
      );
    }
    callbacks.current.onClosed();
  };

  const zoom = (day: VoyageDay) => {
    zoomedFrom.current = document.activeElement;
    setZoomed(day);
  };
  const unzoom = () => {
    setZoomed(null);
    if (zoomedFrom.current instanceof HTMLElement) {
      zoomedFrom.current.focus({ preventScroll: true });
    }
  };

  // The whole visit, up to where the player takes over.
  useLayoutEffect(() => {
    const [dialog, book, from] = [dialogRef.current, bookRef.current, button.current];
    if (!dialog || !book || !from) return;
    const calm = !motionEnabled();
    const stage = new Stage(calm);
    stageRef.current = stage;
    shutting.current = false;
    if (!dialog.open) dialog.showModal();
    book.style.visibility = 'hidden';

    const visit = async () => {
      await journalReady(content.days);
      if (stage.stopped) return;
      book.style.visibility = '';
      from.style.visibility = 'hidden';
      stage.play(part(dialog, 'dim'), [{ opacity: 0 }, { opacity: 1 }], 520);
      stage.play(part(book, 'small'), [{ opacity: 1 }, { opacity: 0 }], FADE_MS, 'linear');
      await fly(stage, book, from, false);
      if (stage.stopped) return;
      flushSync(() => setOpen(true));
      await turnBook(stage, book, false);
      if (stage.stopped) return;
      flushSync(() => setPages(lying(first)));
      if (!pressing) {
        flushSync(() => setStep('reading'));
        return;
      }
      await stage.wait(calm ? 0 : 180);
      if (stage.stopped) return;
      await stampComesIn(stage, book, calm);
      if (stage.stopped) return;
      flushSync(() => setStep('ready'));
      pressRef.current?.focus({ preventScroll: true });
      const stops = [
        stage.sway(part(book, 'tool'), toolAt(1), toolAt(0.72)),
        stage.sway(part(book, 'shadow'), shadowAt(1), shadowAt(0.72)),
      ];
      await new Promise<void>((resolve) => {
        pressed.current = resolve;
      });
      pressed.current = null;
      if (stage.stopped || shutting.current) return;
      stops.forEach((stop) => stop());
      await stampGoesDown(stage, book);
      if (stage.stopped || shutting.current) return;
      navigator.vibrate?.(18);
      flushSync(() => setStep('pressed'));
      void stampGoesUp(stage, book);
      await stage.wait(LOOK_MS);
      if (!stage.stopped) void shut();
    };
    void visit();
    return () => {
      stage.stop();
      from.style.visibility = '';
    };
    // Once per visit: its props don't change while it is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lastWeek = weekOf(Math.min(content.days.length, content.voyage.length - 1));
  const at = pages.low;
  const goTo = async (to: Spread) => {
    const [stage, book] = [stageRef.current, bookRef.current];
    if (step !== 'reading' || to === at || !stage || !book) return;
    const focused = book.contains(document.activeElement);
    const back = to === 'months' || (at !== 'months' && to < at);
    flushSync(() => {
      setStep('moving');
      if (at !== 'months') setLastRead(at);
      setPages({
        top: back ? to : at,
        low: back ? at : to,
        one: null,
        two: back ? { front: to, back: at } : { front: at, back: to },
      });
    });
    await turnPage(stage, book, back);
    if (stage.stopped || shutting.current) return;
    flushSync(() => {
      setPages(lying(to));
      setStep('reading');
    });
    // A page in the air can't hold the focus: on to the corner that turns the same way.
    if (focused) {
      const curls = [...book.querySelectorAll<HTMLElement>('button.journal-curl')];
      const same = curls.find((curl) => (curl.closest('.journal-book-low') === null) === back);
      (same ?? curls[0])?.focus({ preventScroll: true });
    }
  };
  const goOn = () => {
    if (at === 'months') void goTo(weekOf(content.days.length - 1));
    else if (at < lastWeek) void goTo(at + 1);
  };
  const goBack = () => {
    if (at === 'months') void shut();
    else void goTo(at === 0 ? 'months' : at - 1);
  };

  const swipeFrom = useRef<number | null>(null);
  const swiped = useRef(false);
  const swipe = {
    onPointerDown: (event: PointerEvent) => {
      swipeFrom.current = event.clientY;
      swiped.current = false;
    },
    onPointerUp: (event: PointerEvent) => {
      const by = swipeFrom.current === null ? 0 : event.clientY - swipeFrom.current;
      swipeFrom.current = null;
      if (step !== 'reading' || zoomed || Math.abs(by) < SWIPE) return;
      swiped.current = true;
      if (by < 0) goOn();
      else goBack();
    },
  };

  /** What a page's corner does; nothing where the book ends. */
  const turnFrom = (on: Spread | null, half: Half) => {
    if (pressing || on === null) return undefined;
    if (half === 'top') return on === 'months' ? undefined : goBack;
    return on === 'months' || on < lastWeek ? goOn : undefined;
  };

  const page = (half: Half, on: Spread | null, copy = false): ReactNode => (
    <JournalPage
      content={shown}
      spread={on}
      half={half}
      next={!pressing}
      stormsFrom={step === 'pressed' ? undefined : stormsFrom}
      copy={copy}
      onStamp={pressing ? undefined : zoom}
      onMonth={(to) => void goTo(to)}
      onTurn={turnFrom(on, half)}
    />
  );
  // Out while a week is open. On its way back in it still says the month it hung out for.
  const ribbonOut = open && !leaving && at !== 'months';
  const ribbonMonth = monthOfWeek(months, at === 'months' ? lastRead : at);

  return (
    <dialog
      ref={dialogRef}
      className={`journal day-colours${pressing ? ' journal--pressing' : ''}`}
      aria-label={pressing ? 'Today’s stamp' : 'Your journal'}
      onCancel={(event) => {
        event.preventDefault();
        if (zoomed) unzoom();
        else if (!pressing) void shut();
        else {
          // The stamp is pressed all the same.
          stageRef.current?.skip();
          pressed.current?.();
        }
      }}
      onClickCapture={(event) => {
        // The click at the end of a swipe presses nothing.
        if (!swiped.current) return;
        swiped.current = false;
        event.stopPropagation();
      }}
      onClick={(event) => {
        if (step === 'moving' || step === 'pressed') stageRef.current?.skip();
        // Beside the book.
        else if (step === 'reading' && (event.target as Element).matches('.journal-table')) {
          void shut();
        }
      }}
      {...swipe}
    >
      <div data-part="dim" className="journal-dim" />
      <div className="journal-table">
        <div ref={bookRef} className={`journal-book${open ? ' journal-book--open' : ''}`}>
          <div data-part="jolt" className="journal-book-jolt">
            <div data-part="inside" className="journal-book-inside">
              <img
                data-part="shell"
                className="journal-book-shell"
                src={openUrl}
                alt=""
                decoding="sync"
              />
              <div className="journal-book-half journal-book-low" inert={step !== 'reading'}>
                {page('low', pages.low)}
                <span data-part="low-shade" className="journal-book-shade" />
              </div>
              {(['two', 'one'] as const).map((name) => {
                const leaf = pages[name];
                return (
                  <div
                    key={name}
                    data-part={`leaf-${name}`}
                    className="journal-book-half journal-book-leaf"
                    aria-hidden="true"
                    inert
                  >
                    {open && leaf && (
                      <Strip
                        front={page('low', leaf.front, true)}
                        back={page('top', leaf.back, true)}
                      />
                    )}
                  </div>
                );
              })}
              <div data-part="flip" className="journal-book-half journal-book-flip">
                <img
                  data-part="cover"
                  className="journal-book-cover"
                  src={coverUrl}
                  alt=""
                  decoding="sync"
                />
                <div data-part="top" className="journal-book-top" inert={step !== 'reading'}>
                  <div className="journal-book-top-page">
                    {page('top', pages.top)}
                    <span data-part="top-shade" className="journal-book-shade" />
                  </div>
                </div>
              </div>
              <div data-part="straps" className="journal-book-half journal-book-straps">
                <img data-part="strap-under" src={strapUnderUrl} alt="" decoding="sync" />
                <img data-part="strap" src={strapOverUrl} alt="" decoding="sync" />
                <img data-part="buckle" src={buckleUrl} alt="" decoding="sync" />
                {!fromCover && (
                  <img data-part="small" className="journal-book-small" src={smallBookUrl} alt="" />
                )}
              </div>
            </div>
            {pressing && !leaving && <HandStamp days={content.days} />}
          </div>
          {!pressing && (
            <div className={`journal-ribbon${ribbonOut ? ' journal-ribbon--out' : ''}`}>
              <button
                type="button"
                aria-label={`${ribbonMonth.name}, all months`}
                inert={!ribbonOut}
                onClick={() => void goTo('months')}
              >
                {ribbonMonth.name.slice(0, 3)}
              </button>
            </div>
          )}
        </div>
      </div>
      {!pressing && (
        <button type="button" className="visually-hidden" onClick={() => void shut()}>
          Close the journal
        </button>
      )}
      {step === 'ready' && (
        <button
          ref={pressRef}
          type="button"
          className="journal-press"
          aria-label="Press the stamp"
          onClick={() => pressed.current?.()}
        />
      )}
      {zoomed?.stamp && (
        <button
          type="button"
          className="journal-zoom"
          aria-label={`${zoomed.name}, close`}
          ref={(element) => element?.focus({ preventScroll: true })}
          onClick={(event) => {
            event.stopPropagation();
            unzoom();
          }}
        >
          <img src={zoomed.stamp.url} alt="" />
        </button>
      )}
    </dialog>
  );
}

/**
 * A leaf that can bend: strips hinged to each other, each showing its piece of the page on
 * both sides.
 */
function Strip({ front, back, n = 0 }: { front: ReactNode; back: ReactNode; n?: number }) {
  if (n === STRIPS) return null;
  const piece = (content: ReactNode, at: number) => (
    <div
      className="journal-book-strip-page"
      style={{ top: `${-100 * at}%`, height: `${100 * STRIPS}%` }}
    >
      {content}
    </div>
  );
  return (
    <div className="journal-book-strip">
      <div className="journal-book-strip-side">
        {piece(front, n)}
        <span className="journal-book-shade" />
      </div>
      <div className="journal-book-strip-side journal-book-strip-side--back">
        {piece(back, STRIPS - 1 - n)}
        <span className="journal-book-shade" />
      </div>
      <Strip front={front} back={back} n={n + 1} />
    </div>
  );
}

/** What comes over the open pages for the last day: its red line, its wet ink and the stamp. */
function HandStamp({ days }: { days: VoyageDay[] }) {
  const today = days.length - 1;
  const { half, stamp } = slotOf(today);
  const middle = {
    '--x': `${stamp.x}%`,
    '--y': `${stamp.y / 2 + (half === 'low' ? 50 : 0)}%`,
  } as CSSProperties;
  const ink = days[today].stamp;
  return (
    <div className="hand-stamp" style={middle} aria-hidden="true">
      {(['top', 'low'] as const).map((side) => {
        const line = lineTo(days, today, side);
        return (
          line && (
            <svg
              key={side}
              className={`journal-line hand-stamp-line--${side}`}
              viewBox={`0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}`}
              focusable="false"
            >
              <mask
                id={`pen-${side}`}
                maskUnits="userSpaceOnUse"
                x="-20"
                y="-20"
                width="640"
                height="540"
              >
                <path
                  data-part={`pen-${side}`}
                  className="hand-stamp-pen"
                  d={line}
                  pathLength={1}
                />
              </mask>
              <path d={line} mask={`url(#pen-${side})`} />
            </svg>
          )
        );
      })}
      {ink && (
        <img
          data-part="wet"
          className="hand-stamp-ink"
          src={ink.url}
          alt=""
          style={{ width: `${ink.width}%`, rotate: `${stamp.turn}deg` }}
        />
      )}
      <div data-part="shadow" className="hand-stamp-shadow" />
      <img data-part="tool" className="hand-stamp-tool" src={handStampUrl} alt="" />
    </div>
  );
}

const ARRIVES = 'cubic-bezier(.2, .7, .3, 1)';
const FALLS = 'cubic-bezier(.7, 0, 1, .6)';
const LEAVES = 'cubic-bezier(.5, 0, .5, 1)';

/** The red line sets off (or the storms roll in), and the stamp comes to hang over its place. */
async function stampComesIn(stage: Stage, book: Element, calm: boolean) {
  const storms = [...book.querySelectorAll('.journal-book-inside .journal-storm--coming')];
  let line: Promise<unknown> = Promise.resolve();
  if (storms.length > 0) {
    // The light goes, and comes back.
    stage.play(
      part(book, 'low-shade'),
      [
        { opacity: 0 },
        { opacity: 0.34, offset: 0.3 },
        { opacity: 0.3, offset: 0.55 },
        { opacity: 0 },
      ],
      1700,
    );
    await Promise.all(
      storms.map((storm, i) =>
        stage.play(
          storm,
          [
            { opacity: 0, maskPosition: '0 100%' },
            { opacity: 1, offset: 0.25 },
            { opacity: 1, maskPosition: '0 0' },
          ],
          900,
          'ease-in-out',
          420 * i,
        ),
      ),
    );
    if (stage.stopped) return;
  } else {
    const pens = [part(book, 'pen-top'), part(book, 'pen-low')].filter((pen) => pen !== null);
    const each = 1050 / Math.max(1, pens.length);
    line = Promise.all(
      pens.map((pen, i) =>
        stage.play(
          pen,
          [{ strokeDashoffset: 1.02 }, { strokeDashoffset: 0 }],
          each,
          'cubic-bezier(.4, .1, .4, 1)',
          each * i,
        ),
      ),
    );
  }
  const wait = calm ? 0 : 560;
  stage.play(
    part(book, 'shadow'),
    [
      { opacity: 0, transform: 'translate(90%, 70%) scale(1.25)' },
      { ...shadowAt(1), opacity: 0.42 },
    ],
    720,
    ARRIVES,
    wait,
  );
  await Promise.all([
    line,
    stage.play(
      part(book, 'tool'),
      [
        { opacity: 0, transform: 'translate(120%, 45%) rotate(16deg) scale(1.25)' },
        { opacity: 1, offset: 0.06 },
        { ...toolAt(1), opacity: 1 },
      ],
      720,
      ARRIVES,
      wait,
    ),
  ]);
}

function stampGoesDown(stage: Stage, book: Element) {
  stage.play(
    part(book, 'shadow'),
    [
      { ...shadowAt(1), opacity: 0.42 },
      { ...shadowAt(1.2), opacity: 0.36, offset: 0.45, easing: FALLS },
      { ...shadowAt(0), opacity: 0.85 },
    ],
    300,
  );
  return stage.play(
    part(book, 'tool'),
    [
      { ...toolAt(1), opacity: 1 },
      { ...toolAt(1.2), opacity: 1, offset: 0.45, easing: FALLS },
      { ...toolAt(0), opacity: 1 },
    ],
    300,
  );
}

/** The book gives a little, the stamp lifts off and goes, and the wet ink dries. */
async function stampGoesUp(stage: Stage, book: Element) {
  const wet = stage.play(
    part(book, 'wet'),
    [{ opacity: 1 }, { opacity: 1, offset: 0.23 }, { opacity: 0 }],
    1950,
    'ease-in',
  );
  stage.play(
    part(book, 'jolt'),
    [
      { transform: 'none' },
      { transform: 'translateY(4px) scale(.986)', offset: 0.25 },
      { transform: 'translateY(-1px) scale(1.002)', offset: 0.7 },
      { transform: 'none' },
    ],
    260,
    'ease-out',
  );
  await stage.play(
    part(book, 'tool'),
    [
      { ...toolAt(0), opacity: 1 },
      { opacity: 1, transform: 'translateY(.8%) rotate(-5deg) scale(.985)', offset: 0.35 },
      { ...toolAt(0), opacity: 1 },
    ],
    280,
  );
  if (stage.stopped) return;
  stage.play(
    part(book, 'shadow'),
    [
      { ...shadowAt(0), opacity: 0.85 },
      { ...shadowAt(1), opacity: 0.4, offset: 0.45 },
      { opacity: 0, transform: 'translate(120%, 60%) scale(1.3)' },
    ],
    760,
    LEAVES,
  );
  stage.play(
    part(book, 'tool'),
    [
      { ...toolAt(0), opacity: 1 },
      { ...toolAt(1.05), opacity: 1, offset: 0.45 },
      { opacity: 1, offset: 0.8 },
      { opacity: 0, transform: 'translate(110%, 30%) rotate(18deg) scale(1.28)' },
    ],
    760,
    LEAVES,
  );
  await wet;
}

export default Journal;
