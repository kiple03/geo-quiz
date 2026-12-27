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
import { courseTo } from './course';
import coverUrl from './cover.webp';
import handStampUrl from './hand-stamp.webp';
import './Journal.css';
import JournalPage, { Place, type JournalContent } from './JournalPage';
import { PAGE_HEIGHT, PAGE_WIDTH, SLOTS, weekOf, weeksOf, type Half, type Spread } from './layout';
import openUrl from './open.webp';
import { drawable, journalReady, ticketReady } from './pictures';
import smallBookUrl from './small-book.webp';
import strapOverUrl from './strap-over.webp';
import strapUnderUrl from './strap-under.webp';
import restUrl from './ticket-rest.webp';
import ticketUrl from './ticket-ship.webp';
import stubUrl from './ticket-stub.webp';

/** How long a new stamp is looked at before the book shuts. */
const LOOK_MS = 2500;
/** With a day off to come after it, and that ticket itself. */
const SHORT_LOOK_MS = 1500;
/** New pages get this long to be drawn out of sight, when nobody waits for them. */
const SETTLE_MS = 250;
/** The same before a page that the player turns. */
const TAP_MS = 80;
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
  /**
   * A day off to be seen: `earned`, put into the book after the stamp, or `used` for the last
   * day, when the book opens by itself, the ticket is torn there, and the player takes over.
   */
  dayOff?: 'earned' | 'used' | null;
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
  /** The leaves are made, but still out of sight under the book. */
  waiting?: boolean;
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

/** Longest wait for a page's stamps before it turns. */
const STAMPS_MS = 1500;

type Step = 'moving' | 'reading' | 'ready' | 'pressed';

/**
 * The player's travel journal, a leather book over the whole screen. Its movements are in
 * `bookMotion`; what lies on its pages in `JournalPage`.
 */
function Journal({
  content,
  button,
  pressing = false,
  dayOff = null,
  onLeaving,
  onClosed,
}: JournalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bookRef = useRef<HTMLDivElement>(null);
  const pressRef = useRef<HTMLButtonElement>(null);
  const today = content.days.length - 1;
  const weeks = useMemo(() => weeksOf(content.voyage), [content.voyage]);
  const first = pressing ? weekOf(weeks, today) : 'months';
  const [pages, setPages] = useState<Pages>(() => inTheAir(first));
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>('moving');
  const [leaving, setLeaving] = useState(false);
  /** Today's place lights up, as its stamp comes. */
  const [lit, setLit] = useState(false);
  /** The week last opened. */
  const [lastRead, setLastRead] = useState(0);
  const [zoomed, setZoomed] = useState<{ name: string; url: string } | null>(null);
  /** The ticket over the pages, on its way into the book or out of it. */
  const [ticket, setTicket] = useState<'away' | 'out' | 'landed'>('away');
  const zoomedFrom = useRef<Element | null>(null);
  const stageRef = useRef<Stage | null>(null);
  const pressed = useRef<(() => void) | null>(null);
  const shutting = useRef(false);
  const ended = useRef(false);

  // Always the newest, for the one effect that plays the whole visit.
  const callbacks = useRef({ onLeaving, onClosed });
  useEffect(() => {
    callbacks.current = { onLeaving, onClosed };
  });

  /** Before today's stamp is pressed the pages don't have it. */
  const inked = !pressing || step === 'pressed';
  const shown = useMemo(
    () => ({
      ...content,
      days: inked ? content.days : content.days.slice(0, -1),
      daysOff:
        content.daysOff +
        (dayOff === 'earned' && ticket !== 'landed' ? -1 : 0) +
        (dayOff === 'used' && ticket === 'away' ? 1 : 0),
    }),
    [content, inked, dayOff, ticket],
  );
  // The days missed just before today roll in as storms.
  const lastTravelled = content.days.findLastIndex((day, i) => i < today && !day.storm);
  const stormsFrom = pressing ? lastTravelled + 1 : undefined;

  /** Brings leaves into the air; the pages change when the leaves can be seen. */
  const raise = async (book: Element, next: (now: Pages) => Pages, toShut = false) => {
    flushSync(() =>
      setPages((now) => {
        const { one, two } = next(now);
        return { ...now, one, two, waiting: true };
      }),
    );
    await drawable(book, toShut ? SETTLE_MS : TAP_MS);
    if (toShut || !shutting.current) flushSync(() => setPages(next));
  };
  /** The leaves have landed: the pages under them take over. */
  const lay = async (book: Element, spread: Spread) => {
    flushSync(() => setPages((now) => ({ ...now, top: spread, low: spread })));
    await drawable(book, SETTLE_MS);
    if (!shutting.current) flushSync(() => setPages(lying(spread)));
  };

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
    });
    await raise(book, ({ low }) => inTheAir(low), true);
    if (stage.stopped) return;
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
    for (const name of ['dim', 'night']) {
      stage.play(part(dialog, name), [{ opacity: 1 }, { opacity: 0 }], 520);
    }
    stage.play(part(book, 'small'), [{ opacity: 0 }, { opacity: 1 }], FADE_MS, 'linear', 430);
    await fly(stage, book, from, true);
    if (stage.stopped) return;
    from.style.visibility = '';
    ended.current = true;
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

  /**
   * The browser closed the dialog by itself: it lets a page prevent that only once in a row, so a
   * second Escape does it. The visit ends here, today's stamp counted as pressed.
   */
  const closedByBrowser = () => {
    if (ended.current) return;
    ended.current = true;
    stageRef.current?.stop();
    callbacks.current.onLeaving?.();
    callbacks.current.onClosed();
  };

  const zoom = (name: string, url: string | undefined) => {
    if (!url) return;
    zoomedFrom.current = document.activeElement;
    setZoomed({ name, url });
  };
  const unzoom = () => {
    setZoomed(null);
    if (zoomedFrom.current instanceof HTMLElement) {
      zoomedFrom.current.focus({ preventScroll: true });
    }
  };

  /** Turns from one spread to another; the visit waits for the page to lie. */
  const turnTo = async (stage: Stage, book: Element, now: Spread, to: Spread) => {
    const back = to === 'months' || (now !== 'months' && to < now);
    if (now !== 'months') setLastRead(now);
    await raise(book, () => ({
      top: back ? to : now,
      low: back ? now : to,
      one: null,
      two: back ? { front: to, back: now } : { front: now, back: to },
    }));
    if (stage.stopped || shutting.current) return;
    await turnPage(stage, book, back);
    if (stage.stopped || shutting.current) return;
    await lay(book, to);
  };

  /** The stamps on the pages one can turn to from here. */
  const nextReady = (from: Spread) => {
    const now = weekOf(weeks, today);
    const beside = from === 'months' ? [now] : [from - 1, from + 1, 'months' as const];
    void journalReady(
      content,
      beside.filter((spread) => spread === 'months' || weeks[spread] !== undefined),
    );
  };

  // The whole visit, up to where the player takes over.
  useLayoutEffect(() => {
    const [dialog, book, from] = [dialogRef.current, bookRef.current, button.current];
    if (!dialog || !book || !from) return;
    const calm = !motionEnabled();
    const stage = new Stage(calm);
    stageRef.current = stage;
    shutting.current = false;
    ended.current = false;
    if (!dialog.open) dialog.showModal();
    book.style.visibility = 'hidden';

    const visit = async () => {
      await Promise.all([
        journalReady(content, [first]),
        (dayOff !== null || content.daysOff > 0) && ticketReady(),
      ]);
      if (stage.stopped) return;
      book.style.visibility = '';
      from.style.visibility = 'hidden';
      for (const name of ['dim', 'night']) {
        stage.play(part(dialog, name), [{ opacity: 0 }, { opacity: 1 }], 520);
      }
      stage.play(part(book, 'small'), [{ opacity: 1 }, { opacity: 0 }], FADE_MS, 'linear');
      await fly(stage, book, from, false);
      if (stage.stopped) return;
      flushSync(() => setOpen(true));
      await turnBook(stage, book, false);
      if (stage.stopped) return;
      await lay(book, first);
      nextReady(first);
      if (stage.stopped || shutting.current) return;
      if (dayOff === 'used') {
        await stage.wait(calm ? 0 : 600);
        if (stage.stopped || shutting.current) return;
        await tearTicket(stage, book, today, {
          lift: () => flushSync(() => setTicket('out')),
          turn: () => turnTo(stage, book, 'months', weekOf(weeks, today)),
          land: () => flushSync(() => setTicket('landed')),
          over: () => stage.stopped || shutting.current,
        });
        if (stage.stopped || shutting.current) return;
      }
      if (!pressing) {
        flushSync(() => setStep('reading'));
        return;
      }
      await stage.wait(calm ? 0 : 180);
      if (stage.stopped) return;
      await stampComesIn(stage, book, calm, () => flushSync(() => setLit(true)));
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
      await stage.wait(dayOff ? SHORT_LOOK_MS : LOOK_MS);
      if (dayOff && !stage.stopped) {
        flushSync(() => setTicket('out'));
        await keepTicket(stage, book, () => turnTo(stage, book, first, 'months'));
        if (stage.stopped) return;
        flushSync(() => setTicket('landed'));
        await stage.wait(SHORT_LOOK_MS);
      }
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

  // To the end of this month: the months to come stay sealed.
  const thisWeek = weekOf(weeks, today);
  const lastWeek = weeks.findLastIndex(({ month }) => month === weeks[thisWeek].month);
  const at = pages.low;
  const goTo = async (to: Spread) => {
    const [stage, book] = [stageRef.current, bookRef.current];
    if (step !== 'reading' || to === at || !stage || !book) return;
    const focused = book.contains(document.activeElement);
    const back = to === 'months' || (at !== 'months' && to < at);
    flushSync(() => setStep('moving'));
    // A month's first week may be far from the pages prepared so far.
    await Promise.race([journalReady(content, [to]), stage.wait(STAMPS_MS)]);
    if (stage.stopped || shutting.current) return;
    await turnTo(stage, book, at, to);
    nextReady(to);
    if (stage.stopped || shutting.current) return;
    flushSync(() => setStep('reading'));
    // A page in the air can't hold the focus: on to the corner that turns the same way.
    if (focused) {
      const curls = [...book.querySelectorAll<HTMLElement>('button.journal-curl')];
      const same = curls.find((curl) => (curl.closest('.journal-book-low') === null) === back);
      (same ?? curls[0])?.focus({ preventScroll: true });
    }
  };
  const goOn = () => {
    if (at === 'months') void goTo(thisWeek);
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
      taken={lit ? today : undefined}
      stormsFrom={step === 'pressed' ? undefined : stormsFrom}
      copy={copy}
      tearing={dayOff === 'used' && ticket !== 'landed'}
      torn={dayOff === 'used'}
      onStamp={pressing ? undefined : (day) => zoom(day.name, day.stamp?.url)}
      onTicket={() => zoom('Day off', ticketUrl)}
      onMonth={(to) => void goTo(to)}
      onTurn={turnFrom(on, half)}
    />
  );
  // Out while a week is open. On its way back in it still says the month it hung out for.
  const ribbonOut = open && !leaving && at !== 'months';
  const ribbonMonth = weeks[at === 'months' ? lastRead : at].month;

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
      onClose={closedByBrowser}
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
                    className={`journal-book-half journal-book-leaf${pages.waiting ? ' journal-book-leaf--waiting' : ''}`}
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
              <div data-part="cover-plane" className="journal-book-half journal-book-cover-plane">
                <div data-part="flip" className="journal-book-flip">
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
              </div>
              <div data-part="straps" className="journal-book-half journal-book-straps">
                <img data-part="strap-under" src={strapUnderUrl} alt="" decoding="sync" />
                <img data-part="strap" src={strapOverUrl} alt="" decoding="sync" />
                <img data-part="buckle" src={buckleUrl} alt="" decoding="sync" />
                <img data-part="small" className="journal-book-small" src={smallBookUrl} alt="" />
              </div>
            </div>
            {pressing && !leaving && ticket === 'away' && (
              <HandStamp content={content} lit={lit} pressed={step === 'pressed'} />
            )}
            {ticket === 'out' && (
              <div data-part="ticket" className="journal-ticket" aria-hidden="true">
                <img data-part="ticket-rest" src={restUrl} alt="" decoding="sync" />
                <img data-part="ticket-stub" src={stubUrl} alt="" decoding="sync" />
              </div>
            )}
          </div>
          {!pressing && (
            <div className={`journal-ribbon${ribbonOut ? ' journal-ribbon--out' : ''}`}>
              <button
                type="button"
                aria-label={`${ribbonMonth}, all months`}
                inert={!ribbonOut}
                onClick={() => void goTo('months')}
              >
                {ribbonMonth.slice(0, 3)}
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
      {dayOff && (
        <p role="status" className="visually-hidden">
          {ticket !== 'away' &&
            (dayOff === 'earned'
              ? 'You earned a day off: it saves your voyage when you miss a day.'
              : 'You missed a day. Your day off saved the voyage.')}
        </p>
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
      {zoomed && (
        <button
          type="button"
          className={`journal-zoom${zoomed.url === ticketUrl ? ' journal-zoom--ticket' : ''}`}
          aria-label={`${zoomed.name}, close`}
          ref={(element) => element?.focus({ preventScroll: true })}
          onClick={(event) => {
            event.stopPropagation();
            unzoom();
          }}
        >
          <img src={zoomed.url} alt="" decoding="sync" />
        </button>
      )}
      <div data-part="night" className="journal-night" />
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

/**
 * What comes over the open pages for the last day: its red line, its place that lights up, its wet
 * ink and the stamp.
 */
function HandStamp({
  content: { days, voyage },
  lit,
  pressed,
}: {
  content: JournalContent;
  lit: boolean;
  pressed: boolean;
}) {
  const today = days.length - 1;
  const weeks = weeksOf(voyage);
  const at = weekOf(weeks, today);
  const { half, stamp } = SLOTS[today - weeks[at].from];
  const middle = {
    '--x': `${stamp.x}%`,
    '--y': `${stamp.y / 2 + (half === 'low' ? 50 : 0)}%`,
  } as CSSProperties;
  const ink = days[today].stamp;
  const line = courseTo(days.slice(0, -1), weeks, today, at);
  return (
    <div className="hand-stamp" style={middle} aria-hidden="true">
      {line && !pressed && (
        <svg
          className="journal-line journal-line--course"
          viewBox={`0 0 ${PAGE_WIDTH} ${2 * PAGE_HEIGHT}`}
          focusable="false"
        >
          <mask
            id="pen"
            maskUnits="userSpaceOnUse"
            x="-20"
            y="-20"
            width={PAGE_WIDTH + 40}
            height={2 * PAGE_HEIGHT + 40}
          >
            <path data-part="pen" className="hand-stamp-pen" d={line} pathLength={1} />
          </mask>
          <path d={line} mask="url(#pen)" />
        </svg>
      )}
      <div className={`hand-stamp-page hand-stamp-page--${half}`}>
        <Place
          week={weeks[at]}
          index={today}
          start={voyage.start}
          state={pressed ? 'goes' : lit ? 'lights' : 'hidden'}
        />
      </div>
      {ink && (
        <img
          data-part="wet"
          className="hand-stamp-ink"
          src={ink.url}
          alt=""
          decoding="sync"
          style={{ width: `${ink.width}%`, rotate: `${stamp.turn}deg` }}
        />
      )}
      <div data-part="shadow" className="hand-stamp-shadow" />
      <img data-part="tool" className="hand-stamp-tool" src={handStampUrl} alt="" decoding="sync" />
    </div>
  );
}

const ARRIVES = 'cubic-bezier(.2, .7, .3, 1)';
const FALLS = 'cubic-bezier(.7, 0, 1, .6)';
const LEAVES = 'cubic-bezier(.5, 0, .5, 1)';

/** The red line sets off (or the storms roll in), and the stamp comes to hang over its place. */
async function stampComesIn(stage: Stage, book: Element, calm: boolean, light: () => void) {
  const storms = [...book.querySelectorAll('.journal-book-inside .journal-storm--coming')];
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
  }
  light();
  const line = stage.play(
    part(book, 'pen'),
    [{ strokeDashoffset: 1.02 }, { strokeDashoffset: 0 }],
    1050,
    'cubic-bezier(.4, .1, .4, 1)',
  );
  // First the line, then the question mark wonders, then the stamp.
  const wait = calm ? 0 : 1250;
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

/** Where the ticket is: over the middle of the book, or put down on a place in it. */
const HELD: Keyframe = { transform: 'rotate(-4deg)' };
const SETTLES = 'cubic-bezier(.5, 0, .3, 1)';

/**
 * The ticket's place on a page. `share` is how much of the ticket's width the place holds, and
 * `middle` where along the ticket that part's middle is.
 */
function putDown(book: Element, place: Element | null, turn: number, share = 1, middle = 0.5) {
  const ticket = part(book, 'ticket') as HTMLElement | null;
  if (!ticket || !(place instanceof HTMLElement)) return HELD;
  const [on, box] = [place.getBoundingClientRect(), book.getBoundingClientRect()];
  const scale = place.offsetWidth / share / ticket.offsetWidth;
  const angle = (turn * Math.PI) / 180;
  const beside = (middle - 0.5) * ticket.offsetWidth * scale;
  const x = on.x + on.width / 2 - (box.x + box.width / 2) - beside * Math.cos(angle);
  const y = on.y + on.height / 2 - (box.y + box.height / 2) - beside * Math.sin(angle);
  return { transform: `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${scale})` };
}

/** A day off is earned: it is shown large, and goes into its corners on the page of the months. */
async function keepTicket(stage: Stage, book: Element, turn: () => Promise<void>) {
  const ticket = part(book, 'ticket');
  await stage.play(
    ticket,
    [
      { transform: 'translateY(50%) rotate(-12deg) scale(.7)', opacity: 0 },
      { transform: 'rotate(-3deg) scale(1.04)', opacity: 1, offset: 0.7 },
      { ...HELD, opacity: 1 },
    ],
    550,
    'ease-out',
  );
  await stage.wait(1300);
  if (stage.stopped) return;
  await turn();
  if (stage.stopped) return;
  await stage.play(ticket, [HELD, putDown(book, part(book, 'corners'), -5)], 850, SETTLES);
}

/**
 * A day off is used: the ticket leaves its corners, the page turns to the missed day, and the
 * end of the ticket is torn off and stays there.
 */
async function tearTicket(
  stage: Stage,
  book: Element,
  day: number,
  on: { lift: () => void; turn: () => Promise<void>; land: () => void; over: () => boolean },
) {
  on.lift();
  const ticket = part(book, 'ticket');
  await stage.play(ticket, [putDown(book, part(book, 'corners'), -5), HELD], 750, SETTLES);
  if (on.over()) return;
  await on.turn();
  if (on.over()) return;
  await stage.wait(250);
  if (on.over()) return;
  stage.play(
    part(book, 'ticket-stub'),
    [{}, { transform: 'translate(2%, -2%) rotate(3deg)' }],
    300,
  );
  await stage.play(
    part(book, 'ticket-rest'),
    [
      { opacity: 1 },
      { transform: 'translate(-4%, 3%) rotate(-3deg)', opacity: 1, offset: 0.35 },
      { transform: 'translate(-12%, 120%) rotate(-16deg)', opacity: 0 },
    ],
    900,
    'ease-in',
  );
  if (on.over()) return;
  const place = part(book, `stub-${day}`);
  await stage.play(
    ticket,
    [HELD, putDown(book, place, -6, STUB_SHARE, 1 - STUB_SHARE / 2)],
    750,
    SETTLES,
  );
  if (!on.over()) on.land();
}

/** The end that is torn off, as a share of the ticket's width. */
const STUB_SHARE = 0.27;

export default Journal;
