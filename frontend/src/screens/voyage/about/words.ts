/** The numbers and lists on a country's page (pure). */
const number = new Intl.NumberFormat('en');

export const formatNumber = (n: number) => number.format(n);

/** "1.4 billion", "55.8 million", "415,000", "9,800". */
export function formatPeople(n: number): string {
  for (const [size, word] of [
    [1e9, 'billion'],
    [1e6, 'million'],
  ] as const) {
    if (n >= size * 0.9995) {
      const digits = n >= 100 * size ? 0 : 1;
      return `${number.format(Number((n / size).toFixed(digits)))} ${word}`;
    }
  }
  const step = n >= 100_000 ? 1000 : n >= 1000 ? 100 : 10;
  return number.format(n < 100 ? n : Math.round(n / step) * step);
}

export const formatArea = (km2: number) => `${formatNumber(km2)} km²`;

/** "sugar cane, milk" → "Sugar cane, milk". */
export const asLine = (things: readonly string[]) => upper(things.join(', '));

export const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "a, b and c". */
export const inWords = (things: readonly string[]) =>
  things.length < 2
    ? (things[0] ?? '')
    : `${things.slice(0, -1).join(', ')} and ${things[things.length - 1]}`;

export const asSentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

export const EVEREST = 8849;
export const EIFFEL = 330;

/** What a height is compared with; null for Everest itself. */
export function besideHeight(m: number): { name: string; m: number } | null {
  if (m >= EVEREST) return null;
  return m < EIFFEL
    ? { name: 'The Eiffel Tower', m: EIFFEL }
    : { name: 'Mount Everest', m: EVEREST };
}

export interface LocalTime {
  hours: number;
  minutes: number;
  /** "19:43". */
  text: string;
  /** "3 hours ahead of you". */
  difference: string;
}

/** The time in another time zone, and how far it is from the player's. */
export function localTime(timeZone: string, now: Date): LocalTime {
  const [there, here] = [wallClock(now, timeZone), wallClock(now)];
  const [hours, minutes] = [there.getUTCHours(), there.getUTCMinutes()];
  const quarters = Math.round((there.getTime() - here.getTime()) / 900_000);
  return {
    hours,
    minutes,
    text: `${hours}:${String(minutes).padStart(2, '0')}`,
    difference:
      quarters === 0
        ? 'the same as where you are'
        : `${hoursOf(Math.abs(quarters))} ${quarters > 0 ? 'ahead of' : 'behind'} you`,
  };
}

function hoursOf(quarters: number): string {
  const part = ['', '¼', '½', '¾'][quarters % 4];
  const whole = Math.floor(quarters / 4);
  if (!whole) return `${quarters * 15} minutes`;
  return `${whole}${part} ${whole === 1 && !part ? 'hour' : 'hours'}`;
}

/** What a clock on the wall shows, as if it were UTC. */
function wallClock(now: Date, timeZone?: string): Date {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return new Date(
    Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute')),
  );
}
