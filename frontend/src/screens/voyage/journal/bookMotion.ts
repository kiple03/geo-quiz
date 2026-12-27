/**
 * How the journal moves (issue #109), worked out beforehand for the Web Animations API: it
 * flies out of its button, its strap comes undone, the cover lifts and pages bend over. Each
 * movement is a film of keyframes, so it runs smoothly whatever the page is doing.
 */

/** A page that bends is this many strips, hinged to each other. */
export const STRIPS = 10;
/** One keyframe for every so many ms. */
const FRAME_MS = 28;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** Starts and stops gently. */
const gently = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
/** The cover falls shut: held back at first, then faster. */
const fall = (x: number) =>
  x < 0.5 ? (gently(x * 0.9) / gently(0.45)) * 0.38 : 0.38 + 0.62 * ((x - 0.5) * 2) ** 1.35;
/** Most in the middle of a turn, when a page stands up in the light. */
const upright = (x: number) => Math.sin(Math.PI * x);

type Span = readonly [from: number, to: number];
const within = (t: number, [from, to]: Span) => clamp((t - from) / (to - from));

/** When each part moves, in ms. The pages move only while the cover is under them. */
const OPEN = {
  all: 1720,
  buckle: [0, 300],
  strap: [110, 520],
  cover: [330, 1060],
  shift: [330, 1130],
  leaves: [
    [710, 1400],
    [820, 1720],
  ],
} as const;
const SHUT = {
  all: 1330,
  buckle: [1050, 1330],
  strap: [890, 1160],
  cover: [330, 900],
  shift: [330, 960],
  leaves: [
    [110, 690],
    [0, 600],
  ],
} as const;
/** When the shut cover meets the pages. */
export const SHUT_LANDS_MS = SHUT.cover[1] - 20;
const TURN_MS = 820;

/** How far behind the first strip the last one is. */
const LAG = 0.45;
/** How far a strip has turned: the ones further out follow. */
const bent = (t: number, span: Span, strip: number) =>
  gently(within(t, span) * (1 + LAG) - (LAG * strip) / (STRIPS - 1));

/**
 * How high each part lies over the lower page (px); turned over, as far below it. Two parts at
 * one height take turns to be on top in Safari, so all differ; the open leather is under them all.
 */
const LIFT = { two: 0.8, one: 1.6, cover: 2.4, straps: 3.4, shell: -4.5 } as const;

/** Runs animations one can finish early (a tap) or stop (the journal goes away). */
export class Stage {
  private live = new Set<Animation>();
  private skipWait: (() => void) | null = null;
  stopped = false;
  private readonly calm: boolean;

  constructor(calm: boolean) {
    this.calm = calm;
  }

  /** Plays keyframes and keeps the end; resolves when over. */
  play(
    element: Element | null,
    frames: Keyframe[],
    duration: number,
    easing = 'ease-in-out',
    delay = 0,
  ): Promise<void> {
    if (!element || typeof element.animate !== 'function') return Promise.resolve();
    const short = this.calm ? 0.001 : 1;
    const animation = element.animate(frames, {
      duration: duration * short,
      delay: delay * short,
      easing,
      fill: 'both',
    });
    this.live.add(animation);
    return animation.finished.then(
      () => {},
      () => {},
    );
  }

  film(element: Element | null, duration: number, frame: (t: number) => Keyframe) {
    const count = Math.round(duration / FRAME_MS);
    const frames = Array.from({ length: count + 1 }, (_, i) => frame((duration * i) / count));
    return this.play(element, frames, duration, 'linear');
  }

  /** Back and forth until stopped. */
  sway(element: Element | null, from: Keyframe, to: Keyframe): () => void {
    if (this.calm || !element || typeof element.animate !== 'function') return () => {};
    const animation = element.animate([from, to], {
      duration: 1500,
      iterations: Infinity,
      direction: 'alternate',
      easing: 'ease-in-out',
    });
    this.live.add(animation);
    return () => {
      this.live.delete(animation);
      animation.cancel();
    };
  }

  wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, ms);
      this.skipWait = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  }

  /** Ends what is playing now. */
  skip() {
    for (const animation of this.live) {
      const endless = animation.effect?.getTiming().iterations === Infinity;
      if (!endless && animation.playState === 'running') animation.finish();
    }
    this.skipWait?.();
  }

  /** Forgets every animation, so elements look as their styles say. */
  clear() {
    for (const animation of this.live) animation.cancel();
    this.live.clear();
  }

  stop() {
    this.stopped = true;
    this.clear();
    this.skipWait?.();
  }
}

/** One of the book's moving parts. */
export const part = (book: Element, name: string) => book.querySelector(`[data-part="${name}"]`);

/** Between its button and the middle of the screen, in a small arc. */
export function fly(stage: Stage, book: HTMLElement, button: Element, home: boolean) {
  const from = button.getBoundingClientRect();
  const to = book.getBoundingClientRect();
  const x = from.x + from.width / 2 - (to.x + to.width / 2);
  const y = from.y + from.height / 2 - (to.y + to.height / 2);
  // The shut book is 6 % wider than its pages.
  const small = from.width / to.width / 1.06;
  const duration = home ? 560 : 640;
  return stage.film(book, duration, (t) => {
    const u = home ? 1 - t / duration : t / duration;
    const left = x * (1 - gently(u * 1.18));
    const top = y * (1 - gently(u * 0.92 + 0.08 * u * u));
    const turn = (home ? 7 : -9) * upright(u);
    const size = small ** (1 - gently(u)) * (1 + 0.05 * upright(Math.min(1, u * 1.05)));
    return { transform: `translate(${left}px, ${top}px) rotate(${turn}deg) scale(${size})` };
  });
}

/** Bends a leaf over the spine: its angle at a time, from 0 (on the lower page) to 1. */
function bend(
  stage: Stage,
  leaf: Element | null,
  duration: number,
  lift: number,
  turned: (t: number, strip: number) => number,
) {
  const strips = [...(leaf?.querySelectorAll('.journal-book-strip') ?? [])];
  return strips.flatMap((strip, i) => {
    const angle = (t: number, n: number) => (n < 0 ? 0 : 180 * turned(t, n));
    const raised = i === 0 ? ` translateZ(${lift}px)` : '';
    const sides = [...strip.querySelectorAll(':scope > .journal-book-strip-side')];
    return [
      stage.film(strip, duration, (t) => ({
        transform: `rotateX(${angle(t, i) - angle(t, i - 1)}deg)${raised}`,
      })),
      ...sides.flatMap((side, back) => [
        stage.film(side, duration, (t) => ({ opacity: Number(angle(t, i) > 90) === back ? 1 : 0 })),
        stage.film(side.querySelector(':scope > .journal-book-shade'), duration, (t) => ({
          opacity: (back ? 0.24 : 0.15) * upright(angle(t, i) / 180),
        })),
      ]),
    ];
  });
}

/** Opens or shuts the whole book: strap, cover and two pages. */
export function turnBook(stage: Stage, book: Element, shut: boolean) {
  const times = shut ? SHUT : OPEN;
  const open = (t: number, span: Span, ease = gently) => {
    const u = ease(within(t, span));
    return shut ? 1 - u : u;
  };
  const cover = (t: number) => open(t, times.cover, shut ? fall : gently);
  const film = (name: string, frame: (t: number) => Keyframe) =>
    stage.film(part(book, name), times.all, frame);
  const hinge = (t: number) => {
    const undone = open(t, times.buckle);
    return { transform: `rotateX(${-112 * undone}deg)`, opacity: undone > 0.86 ? 0 : 1 };
  };
  return Promise.all([
    ...times.leaves.flatMap((span, n) =>
      bend(
        stage,
        part(book, n ? 'leaf-two' : 'leaf-one'),
        times.all,
        n ? LIFT.two : LIFT.one,
        (t, strip) => {
          const turned = bent(t, span, strip);
          return shut ? 1 - turned : turned;
        },
      ),
    ),
    film('flip', (t) => ({ transform: `rotateX(${180 * cover(t)}deg)` })),
    // Over the pages until the cover stands on edge, then under them.
    film('cover-plane', (t) => ({
      transform: `translateZ(${cover(t) < 0.5 ? LIFT.cover : -LIFT.cover}px)`,
    })),
    film('cover', (t) => ({ opacity: cover(t) < 0.5 ? 1 : 0 })),
    film('top', (t) => ({ opacity: cover(t) < 0.5 ? 0 : 1 })),
    film('top-shade', (t) => ({ opacity: 0.5 * upright(cover(t)) })),
    film('low-shade', (t) => {
      const [one, two] = times.leaves;
      return { opacity: 0.62 * (1 - (cover(t) + open(t, one) + open(t, two)) / 3) };
    }),
    // The open leather is a little wider than the shut book: it grows out from under the cover.
    // Shut, nothing of it may show beside the cover, or it pops up as the book lands.
    film('shell', (t) => {
      const grown = gently(cover(t) * 1.6);
      return {
        transform: `translateZ(${LIFT.shell}px) scale(${0.91 + 0.09 * grown}, ${0.94 + 0.06 * grown})`,
      };
    }),
    film('inside', (t) => ({ transform: `translateY(${-25 * (1 - open(t, times.shift))}%)` })),
    // On the cover until the strap has swung past the book's edge, then behind it: the cover opens
    // over it.
    film('straps', (t) => ({
      transform: `translateZ(${open(t, times.strap) < 0.5 ? LIFT.straps : -LIFT.straps}px)`,
    })),
    film('strap', (t) => {
      const loose = open(t, times.strap);
      return {
        transform: `rotateX(${180 * loose}deg)`,
        filter: `brightness(${1 - 0.35 * loose})`,
      };
    }),
    film('strap-under', hinge),
    film('buckle', hinge),
  ]);
}

/** Turns one page of the open book, on (up) or back (down). */
export function turnPage(stage: Stage, book: Element, back: boolean) {
  return Promise.all(
    bend(stage, part(book, 'leaf-two'), TURN_MS, LIFT.two, (t, strip) => {
      const turned = bent(t, [0, TURN_MS], strip);
      return back ? 1 - turned : turned;
    }),
  );
}

/** The hand stamp and its shadow at a height over the paper: 0 on it, 1 waiting. */
export const toolAt = (height: number): Keyframe => ({
  transform: `translateY(${-30 * height}%) rotate(${-5 + 4 * height}deg) scale(${1 + 0.09 * height})`,
});
export const shadowAt = (height: number): Keyframe => ({
  transform: `translate(${16 * height}%, ${9 * height}%) rotate(-5deg) scale(${1 + 0.1 * height})`,
});
