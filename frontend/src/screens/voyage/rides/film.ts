import type { Craft, Stretch } from '../../../data/voyage';
import { CRAFTS, CREW, CREW_SHEET, RIDES, STILL, pictureAt, stepAt, teamPicture } from './rides';
import type { Trip } from './trip';

/** Moves are worked out for so many moments a second, and straight between them. */
const MOMENTS = 25;
/** A picture may change more often: a car's wheels would seem to turn backwards. */
const PICTURES = 50;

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
        element.animate(
          moments.map((t) => ({ ...frame(t), offset: t })),
          { ...timing, composite },
        ),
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

/** The puffs of the train's smoke at one time, and how long each is seen. */
export const PUFFS = 9;
const PUFF_S = 0.9;
/** The top of the chimney, from the train's middle and its picture's top. */
const CHIMNEY = [118, 4] as const;

/** A balloon rises, sways, comes down and has a shadow; a train shakes and smokes. */
function filmCraft(
  film: Filmer,
  element: HTMLElement,
  { kind, tunnel }: Craft,
  i: number,
  trip: Trip,
  from: number,
  unit: number,
) {
  const { height, box } = CRAFTS[kind];
  const seconds = (t: number) => t * trip.length;
  const up = (t: number) => trip.up(i, seconds(t));
  const part = (name: string) => element.querySelector(`[data-craft="${name}"]`);
  film.move(element, (t) => ({
    transform: `translateX(${(trip.rideAt(i, seconds(t)) - from) * unit}px)`,
    opacity: i === 0 ? 1 : Math.min(1, seconds(t) / APPEARS_S),
  }));
  for (const p of CREW) {
    film.switch(part(`crew-${p}`), 'opacity', (t) => (trip.person(p, seconds(t)).on === i ? 1 : 0));
  }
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
  film.move(part('body'), (t) => ({
    transform: `translateY(${runs(t) ? Math.sin(seconds(t) * 22) * 0.7 * unit : 0}px)`,
  }));
  const smokes = (t: number) => CREW.every((p) => trip.person(p, seconds(t)).on === i);
  element.querySelectorAll('[data-puff]').forEach((puff, n) => {
    film.move(puff, (t) => {
      const age = (seconds(t) / PUFF_S + n / PUFFS) % 1;
      const x = CHIMNEY[0] - age * (runs(t) ? 230 : 40) + Math.sin(n * 5) * 7;
      const at = trip.rideAt(i, seconds(t)) + x;
      const hidden = tunnel && at > tunnel.from && at < tunnel.to;
      return {
        transform: `translate(${x * unit}px, ${(box.top + CHIMNEY[1] - age * 95) * unit}px) scale(${(8 + age * 26) / 34})`,
        opacity: smokes(t) && !hidden ? (1 - age) * 0.75 : 0,
      };
    });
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

  stretches.forEach(({ ride, craft, from }, i) => {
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
