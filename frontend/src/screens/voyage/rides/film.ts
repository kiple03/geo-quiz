import type { Stretch } from '../../../data/voyage';
import { CREW, CREW_SHEET, RIDES, STILL, pictureAt, stepAt, teamPicture } from './rides';
import type { Trip } from './trip';

/** Moves are worked out for so many moments a second, and straight between them. */
const MOMENTS = 25;
/** A picture may change more often: a car's wheels would seem to turn backwards. */
const PICTURES = 60;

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

  stretches.forEach(({ ride, from }, i) => {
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
