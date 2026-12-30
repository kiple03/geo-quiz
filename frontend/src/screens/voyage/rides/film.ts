import type { Craft, Stretch } from '../../../data/voyage';
import { sunk } from './divePlan';
import {
  CRAFTS,
  CREW,
  CREW_SHEET,
  LAND,
  RIDES,
  STILL,
  gently,
  pictureAt,
  stepAt,
  teamPicture,
} from './rides';
import type { Trip } from './trip';

/** Moves are worked out for so many moments a second, and straight between them. */
const MOMENTS = 25;
/** A picture may change more often: a car's wheels would seem to turn backwards. */
const PICTURES = 60;

/** One round of the waves on the line between air and water, in px of the painting (`Dive`). */
export const WAVE = 600;

/** Without the moments in the middle of a rest: Safari is slow to start with thousands of them. */
function withoutRests(frames: Keyframe[]): Keyframe[] {
  const looks = frames.map((frame) => JSON.stringify({ ...frame, offset: 0 }));
  return frames.filter((_, i) => looks[i] !== looks[i - 1] || looks[i] !== looks[i + 1]);
}

/** Makes animations of functions of the time (0 to 1), all for the same `duration` (ms). */
export function filmer(duration: number) {
  const momentsAt = (rate: number) => {
    const count = Math.ceil((duration / 1000) * rate);
    return Array.from({ length: count + 1 }, (_, i) => i / count);
  };
  const moments = momentsAt(MOMENTS);
  const pictures = momentsAt(PICTURES);
  const animations: Animation[] = [];
  const timing = { duration, fill: 'both' as const };
  return {
    animations,
    /** Something that changes all the time, like a place. `add`: on top of how it moves by itself. */
    move(
      element: Element | null,
      frame: (t: number) => Keyframe,
      composite: CompositeOperation = 'replace',
    ) {
      if (!element) return;
      animations.push(
        element.animate(withoutRests(moments.map((t) => ({ ...frame(t), offset: t }))), {
          ...timing,
          composite,
        }),
      );
    },
    /**
     * Something that does the same again and again, straight from its start to its end, and is so
     * far (`share` of a round) at first. For what there is much of: worked out moment by moment,
     * the steamer's water alone kept Safari from drawing for seconds.
     */
    loop(
      element: Element | null,
      seconds: number,
      share: number,
      frame: (age: number) => Keyframe,
    ) {
      if (!element) return;
      const round = seconds * 1000;
      animations.push(
        element.animate([frame(0), frame(1)], {
          duration: round,
          delay: -share * round,
          iterations: duration / round + share,
          fill: 'both',
        }),
      );
    },
    /** Something that stays for a while, like a picture: at once from one to the next. */
    switch(
      element: Element | null,
      property: 'opacity' | 'backgroundPosition',
      at: (t: number) => string | number,
    ) {
      if (!element) return;
      const frames: Keyframe[] = [];
      let last: string | number | null = null;
      for (const t of pictures) {
        const value = at(t);
        if (value === last && t < 1) continue;
        frames.push({ [property]: value, offset: t, easing: 'step-end' });
        last = value;
      }
      animations.push(element.animate(frames, timing));
    },
  };
}

type Filmer = ReturnType<typeof filmer>;

/** A ride that waits further on comes out of the mist. */
const APPEARS_S = 0.5;

/** The car on the grass, up and down. */
const rock = (x: number) => Math.sin(x / 23) * 1.2 + Math.sin(x / 61) * 0.8;

/** The puffs of a chimney's smoke at one time, and how long each is seen. */
export const PUFFS = 9;
const PUFF_S = 0.9;
/** The strokes of white water behind the steamer, the last ones before its bow. */
export const WAKES = 18;
const WAKE_S = 1 / 1.3;
const BOW_WAKES = 4;
/** The submarine's bubbles. */
export const BUBBLES = 12;
const BUBBLE_S = 1 / 0.7;

/** Who is in a craft, and the pictures of it on its way. */
function filmCrew(film: Filmer, element: HTMLElement, { kind }: Craft, i: number, trip: Trip) {
  const { steps } = CRAFTS[kind];
  const seconds = (t: number) => t * trip.length;
  const part = (name: string) => element.querySelector(`[data-craft="${name}"]`);
  const isOn = (p: number, t: number) => trip.person(p, seconds(t)).on === i;
  const allOn = (t: number) => CREW.every((p) => isOn(p, t));
  for (const p of CREW) {
    film.switch(part(`crew-${p}`), 'opacity', (t) => (isOn(p, t) && !(steps && allOn(t)) ? 1 : 0));
  }
  if (!steps) return;
  film.switch(part('empty'), 'opacity', (t) => (allOn(t) ? 0 : 1));
  film.switch(part('team'), 'opacity', (t) => (allOn(t) ? 1 : 0));
  film.switch(part('team'), 'backgroundPosition', (t) => {
    if (!trip.moving(i, seconds(t))) return stepPlace(0);
    return stepPlace(
      'px' in steps
        ? stepAt(trip.rideAt(i, seconds(t)), steps.px)
        : stepAt(seconds(t), steps.seconds),
    );
  });
}

/** One of the six pictures of a craft on its way. */
const stepPlace = (step: number) => `0 ${step * 20}%`;

/** 0 where the way begins and ends, and 1 between: what the crew rests on lies still there, without smoke. */
const underWay = (seconds: number, trip: Trip) =>
  gently(seconds / CALM_S) * gently((trip.length - seconds) / CALM_S);
const CALM_S = 0.8;

/** How the submarine floats, dives and turns, from where it lies at a pier. */
function swims(i: number, trip: Trip, unit: number) {
  return (t: number) => {
    const seconds = t * trip.length;
    const under = trip.under(i, seconds);
    const floats =
      Math.sin(seconds * 2) * 3 * underWay(seconds, trip) +
      Math.sin(seconds * 1.7) * 13 * gently(under * 2 - 1);
    // Its nose points down on its way down, and up again.
    const down = trip.under(i, seconds + 0.02) >= under ? 1 : -1;
    const turned = down * 0.17 * Math.sin(Math.PI * under);
    return { y: (sunk(under).submarine + floats) * unit, turned };
  };
}

/**
 * A balloon rises, sways, comes down and has a shadow; a train shakes and smokes; a steamer has a
 * wake; a submarine dives (the rest of that is `filmDive`).
 */
function filmCraft(
  film: Filmer,
  element: HTMLElement,
  craft: Craft,
  i: number,
  trip: Trip,
  from: number,
  unit: number,
) {
  const { kind, tunnel } = craft;
  const { height, chimney, feet, speed } = CRAFTS[kind];
  const seconds = (t: number) => t * trip.length;
  const up = (t: number) => trip.up(i, seconds(t));
  const part = (name: string) => element.querySelector(`[data-craft="${name}"]`);
  // Where it stands has the usual height in it already (`CraftAt`).
  const stands = feet === undefined ? 0 : LAND - feet;
  film.move(element, (t) => ({
    transform: `translate(${(trip.rideAt(i, seconds(t)) - from) * unit}px, ${(trip.low(i, seconds(t)) - stands) * unit}px)`,
    opacity: i === 0 ? 1 : Math.min(1, seconds(t) / APPEARS_S),
  }));
  filmCrew(film, element, craft, i, trip);
  if (height) {
    const lift = (t: number) => up(t) * (height + Math.sin(seconds(t) * 1.5) * 6);
    film.move(part('body'), (t) => ({
      transform: `translateY(${-lift(t) * unit}px) rotate(${Math.sin(seconds(t) * 1.1) * 0.018 * up(t)}rad)`,
    }));
    film.move(part('shadow'), (t) => ({
      transform: `translateX(${lift(t) * 0.4 * unit}px) scaleX(${1 + lift(t) / 310})`,
      opacity: 1 - up(t),
    }));
    return;
  }
  const runs = (t: number) => trip.moving(i, seconds(t));
  if (kind === 'train') {
    film.move(part('body'), (t) => ({
      transform: `translateY(${runs(t) ? Math.sin(seconds(t) * 22) * 0.7 * unit : 0}px)`,
    }));
  }
  if (kind === 'submarine') {
    const swim = swims(i, trip, unit);
    film.move(part('body'), (t) => {
      const { y, turned } = swim(t);
      return { transform: `translateY(${y}px) rotate(${turned}rad)` };
    });
    film.move(part('foam'), (t) => ({ opacity: 1 - gently(trip.under(i, seconds(t)) * 4) }));
  }
  if (kind === 'steamer') {
    film.move(part('body'), (t) => ({
      transform: `translateY(${Math.sin(seconds(t) * 1.9) * 1.6 * underWay(seconds(t), trip) * unit}px)`,
    }));
    const pace = (t: number) =>
      Math.min(1, (trip.rideAt(i, seconds(t) + 0.1) - trip.rideAt(i, seconds(t))) / (speed / 10));
    film.move(part('wakes'), (t) => ({ opacity: pace(t) }));
    element.querySelectorAll('[data-wake]').forEach((wake, n) => {
      const bow = n >= WAKES - BOW_WAKES;
      const size = bow ? 0.5 : 1;
      const share = bow ? (n - WAKES + BOW_WAKES) / BOW_WAKES : n / (WAKES - BOW_WAKES);
      film.loop(wake, WAKE_S, share, (age) => ({
        transform: `translate(${((bow ? 345 : -60) - age * 330 * size) * unit}px, ${((n % 4) * 7 + age * 9) * unit}px) scaleX(${(0.45 + age * 0.55) * size})`,
        opacity: (1 - age) * (bow ? 0.3 : 0.7),
      }));
    });
    // Its smoke rises where it lies still, and trails behind it on its way.
    film.move(part('smoke-still'), (t) => ({
      opacity: (1 - pace(t)) * underWay(seconds(t), trip),
    }));
    film.move(part('smoke-trails'), (t) => ({
      opacity: pace(t) * underWay(seconds(t), trip),
    }));
    element.querySelectorAll('[data-puff]').forEach((puff, n) => {
      const drift = n < PUFFS ? 40 : 230;
      film.loop(puff, PUFF_S, (n % PUFFS) / PUFFS, (age) => ({
        transform: `translate(${(chimney![0] - age * drift + Math.sin((n % PUFFS) * 5) * 7) * unit}px, ${(chimney![1] - age * 95) * unit}px) scale(${(8 + age * 26) / 34})`,
        opacity: (1 - age) * 0.75,
      }));
    });
    return;
  }
  if (!chimney) return;
  const smokes = (t: number) => CREW.every((p) => trip.person(p, seconds(t)).on === i);
  element.querySelectorAll('[data-puff]').forEach((puff, n) => {
    film.move(puff, (t) => {
      const age = (seconds(t) / PUFF_S + n / PUFFS) % 1;
      const x = chimney[0] - age * (runs(t) ? 230 : 40) + Math.sin(n * 5) * 7;
      const at = trip.rideAt(i, seconds(t)) + x;
      const hidden = tunnel && at > tunnel.from && at < tunnel.to;
      return {
        transform: `translate(${x * unit}px, ${(chimney[1] - age * 95) * unit}px) scale(${(8 + age * 26) / 34})`,
        opacity: smokes(t) && !hidden ? (1 - age) * 0.75 : 0,
      };
    });
  });
}

/** What walks in front of the crew. */
function filmPack(
  film: Filmer,
  element: HTMLElement,
  { craft, from }: NonNullable<Stretch['pack']>[number],
  at: (t: number) => ReturnType<Trip['packAt']>,
  unit: number,
) {
  const { feet = LAND, steps } = CRAFTS[craft.kind];
  const part = (name: string) => element.querySelector(`[data-craft="${name}"]`);
  film.move(element, (t) => ({
    transform: `translate(${(at(t).x - from) * unit}px, ${(at(t).low - LAND + feet) * unit}px)`,
  }));
  film.switch(part('empty'), 'opacity', (t) => (at(t).walks ? 0 : 1));
  film.switch(part('team'), 'opacity', (t) => (at(t).walks ? 1 : 0));
  film.switch(part('team'), 'backgroundPosition', (t) =>
    stepPlace(steps && 'px' in steps ? stepAt(at(t).x, steps.px) : 0),
  );
}

/** Under water (`Dive`), in step with the view, whose left end is at `viewAt` (screen px). */
export function filmDive(
  film: Filmer,
  journey: HTMLElement,
  stretches: readonly Stretch[],
  trip: Trip,
  unit: number,
  width: number,
  viewAt: (t: number) => number,
) {
  const i = stretches.findIndex(({ craft }) => craft?.reef);
  const below = journey.querySelector<HTMLElement>('[data-part="below"]');
  if (i < 0 || !below) return;
  const craft = stretches[i].craft!;
  const reef = craft.reef!;
  const part = (name: string) => below.querySelector<HTMLElement>(`[data-dive="${name}"]`);
  const under = (t: number) => trip.under(i, t * trip.length);
  const water = (t: number) => sunk(under(t)).water * unit;
  /** The surface on the screen: the view sinks. */
  const surface = (t: number) => water(t) - sunk(under(t)).view * unit;
  film.move(part('water'), (t) => ({ transform: `translateY(${surface(t)}px)` }));
  film.move(part('still'), (t) => ({ transform: `translateY(${-water(t)}px)` }));
  // It fills the view: a wide, low one draws it out (`Dive.css`).
  const spare = Math.min(0, width - reef.width * unit);
  film.move(part('reef'), (t) => ({
    transform: `translateX(${Math.min(0, Math.max(spare, reef.from * unit - viewAt(t)))}px)`,
  }));
  film.move(part('line'), (t) => ({
    transform: `translate(${-under(t) * 0.88 * WAVE * unit}px, ${surface(t)}px)`,
    opacity: 1 - gently(under(t) * 8 - 7),
  }));
  const submarine = part('submarine');
  if (!submarine) return;
  const swim = swims(i, trip, unit);
  film.move(submarine, (t) => ({
    transform: `translateX(${trip.rideAt(i, t * trip.length) * unit - viewAt(t)}px)`,
  }));
  film.move(submarine.querySelector('[data-craft="body"]'), (t) => {
    const { y, turned } = swim(t);
    return { transform: `translateY(${y}px) rotate(${turned}rad)` };
  });
  filmCrew(film, submarine, craft, i, trip);
  film.move(part('bubbles'), (t) => ({ transform: `translateY(${swim(t).y}px)` }));
  film.switch(part('bubbles'), 'opacity', (t) => (under(t) > 0.45 ? 1 : 0));
  submarine.querySelectorAll('[data-bubble]').forEach((bubble, n) => {
    film.loop(bubble, BUBBLE_S, n / BUBBLES, (age) => ({
      transform: `translate(${(-225 - age * 90 + Math.sin(n * 3) * 7) * unit}px, ${(674 - age * 190) * unit}px)`,
      opacity: (1 - age) * 0.8,
    }));
  });
}

/** The rides of a day's journey and its crew (`Crew`), in step with the trip. */
export function filmTrip(
  film: Filmer,
  strip: HTMLElement,
  stretches: readonly Stretch[],
  trip: Trip,
  /** One px of the painting on the screen. */
  unit: number,
) {
  const seconds = (t: number) => t * trip.length;
  const shift = (x: number, y = 0) => ({ transform: `translate(${x * unit}px, ${y * unit}px)` });
  const all = (part: string) => strip.querySelectorAll<HTMLElement>(`[data-part="${part}"]`);

  stretches.forEach(({ ride, craft, from, pack = [] }, i) => {
    pack.forEach((yak, n) => {
      for (const element of all(`pack-${i}-${n}`)) {
        filmPack(film, element, yak, (t) => trip.packAt(i, n, seconds(t)), unit);
      }
    });
    if (craft) {
      for (const element of all(`ride-${i}`)) filmCraft(film, element, craft, i, trip, from, unit);
    }
    if (!ride) return;
    const { sheet, herd, car, seats, ground, stride } = RIDES[ride];
    const personAt = (p: number, t: number) => trip.person(p, seconds(t));
    const isOn = (p: number, t: number) => personAt(p, t).on === i;
    const allOn = (t: number) => CREW.every((p) => isOn(p, t));
    // Twice there in a Sunday's danger.
    for (const element of all(`ride-${i}`)) {
      film.move(element, (t) => ({
        ...shift(trip.rideAt(i, seconds(t)) - from, car ? rock(trip.rideAt(i, seconds(t))) : 0),
        opacity: i === 0 ? 1 : Math.min(1, seconds(t) / APPEARS_S),
      }));
      const step = (t: number, ahead: number) =>
        trip.moving(i, seconds(t)) ? stepAt(trip.rideAt(i, seconds(t)) + ahead, stride) : null;
      if (sheet && !herd) {
        film.switch(element.querySelector('[data-team]'), 'backgroundPosition', (t) =>
          pictureAt(
            sheet,
            teamPicture(
              ride,
              CREW.map((p) => isOn(p, t)),
              step(t, 0),
            ),
          ),
        );
      }
      for (const p of CREW) {
        if (sheet && herd) {
          film.switch(element.querySelector(`[data-animal="${p}"]`), 'backgroundPosition', (t) =>
            pictureAt(sheet, isOn(p, t) ? (step(t, seats[p][0] + p * 31) ?? 0) : STILL, p),
          );
          continue;
        }
        if (car) continue;
        const rider = element.querySelector(`[data-rider="${p}"]`);
        film.switch(rider, 'opacity', (t) => (isOn(p, t) && !(sheet && allOn(t)) ? 1 : 0));
        if (sheet) continue;
        film.move(rider, (t) => {
          const { x, y, on } = personAt(p, t);
          return on === i
            ? shift(x - trip.rideAt(i, seconds(t)), y - ground)
            : shift(seats[p][0], seats[p][1] - ground);
        });
        film.switch(rider, 'backgroundPosition', (t) => {
          const { on, step: walked } = personAt(p, t);
          return pictureAt(CREW_SHEET, on === i ? (walked ?? STILL) : STILL, p);
        });
      }
    }
  });

  for (const p of CREW) {
    for (const walker of all(`walker-${p}`)) {
      const at = (t: number) => trip.person(p, seconds(t));
      film.move(walker, (t) => shift(at(t).x, at(t).y));
      film.switch(walker, 'opacity', (t) => (at(t).on === null ? 1 : 0));
      film.switch(walker, 'backgroundPosition', (t) =>
        pictureAt(CREW_SHEET, at(t).step ?? STILL, p),
      );
    }
  }
}
