import type {
  JourneyPicture,
  Ride,
  Stop,
  Voyage,
  VoyageDanger,
  VoyageStamp,
  VoyageApi,
  VoyageDay,
  VoyageEntry,
} from '../voyage';
import algeria from './algeria.webp';
import canada from './canada.webp';
import darkRain from './dark-rain.webp';
import darkSand from './dark-sand.webp';
import darkSea from './dark-sea.webp';
import darkSnow from './dark-snow.webp';
import guatemala from './guatemala.webp';
import guatemalaInk from './guatemala-ink.webp';
import kenya from './kenya.webp';
import monaco from './monaco.webp';
import morocco from './morocco.webp';
import rainSwitzerland from './rain-switzerland.webp';
import snowCanada from './snow-canada.webp';
import snowIceland from './snow-iceland.webp';
import stampAlgeria from './stamp-algeria.webp';
import stampCanada from './stamp-canada.webp';
import stampGuatemala from './stamp-guatemala.webp';
import stampIceland from './stamp-iceland.webp';
import stampKenya from './stamp-kenya.webp';
import stampMonaco from './stamp-monaco.webp';
import stampMorocco from './stamp-morocco.webp';
import stampSwitzerland from './stamp-switzerland.webp';
import stampTunisia from './stamp-tunisia.webp';
import stampUk from './stamp-uk.webp';
import stampOutlines from './stampOutlines.json';
import switzerland from './switzerland.webp';
import switzerlandInk from './switzerland-ink.webp';
import tunisia from './tunisia.webp';
import uk from './uk.webp';

/**
 * Made-up weeks to look at the page with, in development only (main.tsx) and in tests: no
 * server, no round, and they start again when the page is loaded anew. The arrival is a chunk of its own, loaded once the round is finished, as the real one
 * will be an answer from the server.
 */
const at = (url: string, from: number, width: number): JourneyPicture => ({ url, from, width });

/** `width` as in `VoyageStamp`: a wide one is larger, a tall one narrower. */
export const stamp = (
  url: string,
  country: keyof typeof stampOutlines,
  width = 40,
): VoyageStamp => ({ url, width, outline: stampOutlines[country] });

const day = (
  date: string,
  countryId: string,
  name: string,
  picture: JourneyPicture,
  pressed: VoyageStamp,
  ink: JourneyPicture | null = null,
): VoyageDay => ({
  date,
  countryId,
  name,
  from: picture.from,
  picture,
  ink,
  veil: null,
  missed: ink !== null,
  storm: ink !== null,
  dayOff: false,
  stamp: pressed,
});

export const TRIAL_PLAYERS: readonly VoyageEntry[] = [
  { username: 'Nora', score: 10, durationMs: 58_200, you: false },
  { username: 'Jonas', score: 10, durationMs: 71_700, you: false },
  { username: 'Ida', score: 9, durationMs: 55_900, you: false },
  { username: 'Signe', score: 8, durationMs: 80_100, you: false },
];

// One country of each kind of landscape. A picture is 2 px wider than its day, under the next
// one, so no seam shows. The last one ends in its own scene, so it shows nothing of today's country.
const canadaToKenya = [
  day('2027-01-01', 'CAN', 'Canada', at(canada, 0, 1812), stamp(stampCanada, 'canada', 45)),
  day('2027-01-02', 'GBR', 'United Kingdom', at(uk, 1810, 2442), stamp(stampUk, 'uk', 24.5)),
  day('2027-01-03', 'MAR', 'Morocco', at(morocco, 4250, 2482), stamp(stampMorocco, 'morocco')),
  day('2027-01-04', 'KEN', 'Kenya', at(kenya, 6730, 2182), stamp(stampKenya, 'kenya')),
];
const SWITZERLAND = ['2027-01-05', 'CHE', 'Switzerland', at(switzerland, 8910, 2182)] as const;
const GUATEMALA = ['2027-01-06', 'GTM', 'Guatemala', at(guatemala, 11_090, 3550)] as const;

export const DAYS: readonly VoyageDay[] = [
  ...canadaToKenya,
  day(...SWITZERLAND, stamp(stampSwitzerland, 'switzerland')),
  day(...GUATEMALA, stamp(stampGuatemala, 'guatemala')),
];
/** Where the crew rests after each of these days, where the mist begins, and what it left that day. */
const NIGHTS: readonly { rest: Stop; mist: number; left?: Stop }[] = [
  { rest: { ride: 'sledge', at: 430 }, mist: 1080 },
  { rest: { ride: 'boat', at: 2600 }, mist: 3440, left: { ride: 'sledge', at: 590 } },
  { rest: { ride: 'camels', at: 5420 }, mist: 6020, left: { ride: 'boat', at: 4162 } },
  { rest: { ride: 'car', at: 7500 }, mist: 8560, left: { ride: 'camels', at: 6200 } },
  { rest: { ride: 'horses', at: 9760 }, mist: 10_440, left: { ride: 'car', at: 8900 } },
  { rest: { ride: null, at: 12_470 }, mist: 12_740, left: { ride: 'horses', at: 10_560 } },
];
const leftIn = (nights: typeof NIGHTS) => nights.flatMap(({ left }) => left ?? []);

const voyage: Voyage = {
  date: '2027-01-07',
  before: [],
  beforeInk: null,
  days: [...DAYS],
  streak: 6,
  ...NIGHTS[5],
  left: leftIn(NIGHTS),
  danger: null,
  daysOff: 0,
  dayOffUsed: false,
  board: [...TRIAL_PLAYERS],
  arrival: null,
  start: '2027-01-01',
  length: 197,
};

/** An earlier day of the week, to see its way into the next country: `/voyage?day=2` to `7`. */
const earlierVoyage = (day: number): Voyage => ({
  ...voyage,
  days: DAYS.slice(0, day - 1),
  streak: day - 1,
  ...NIGHTS[day - 2],
  left: leftIn(NIGHTS.slice(0, day - 1)),
});

/** The same week for a player who has been away for two days: `/voyage?missed`. */
const awayVoyage: Voyage = {
  ...voyage,
  days: [
    ...canadaToKenya,
    day(...SWITZERLAND, stamp(stampSwitzerland, 'switzerland'), at(switzerlandInk, 8650, 2770)),
    day(...GUATEMALA, stamp(stampGuatemala, 'guatemala'), at(guatemalaInk, 10_830, 3970)),
  ],
  streak: 0,
  // Nothing of theirs is in the countries they missed.
  left: leftIn(NIGHTS.slice(0, 4)),
};

// Sundays (`/voyage?sunday=sea`), a week for each danger.
const seaVoyage: Voyage = {
  ...voyage,
  rest: { ride: 'boat', at: 14_220 },
  mist: 14_320,
  left: [],
  danger: { kind: 'sea', from: 10_560, dark: at(darkSea, 10_000, 4400), water: 13_100 },
};
const otherWeek = (
  first: number,
  names: readonly [id: string, name: string, picture: JourneyPicture, stamp: VoyageStamp][],
  { ride, ...danger }: { ride: Ride; danger: VoyageDanger } & Partial<Voyage>,
): Voyage => ({
  ...voyage,
  days: names.map(([id, name, picture, stamped], i) =>
    day(`2027-01-${String(first + i).padStart(2, '0')}`, id, name, picture, stamped),
  ),
  start: `2027-01-${String(first).padStart(2, '0')}`,
  streak: names.length,
  rest: { ride, at: 3330 },
  mist: 3700,
  left: [],
  ...danger,
});
const snowVoyage = otherWeek(
  4,
  [
    ['ISL', 'Iceland', at(snowIceland, 0, 1912), stamp(stampIceland, 'iceland')],
    ['CAN', 'Canada', at(snowCanada, 1910, 3882), stamp(stampCanada, 'canada')],
  ],
  {
    ride: 'sledge',
    rest: { ride: 'sledge', at: 4357 },
    mist: 5070,
    danger: { kind: 'snow', from: 420, dark: at(darkSnow, 0, 5210), water: null },
  },
);
const sandVoyage = otherWeek(
  13,
  [
    ['DZA', 'Algeria', at(algeria, 0, 2502), stamp(stampAlgeria, 'algeria')],
    ['TUN', 'Tunisia', at(tunisia, 2500, 1102), stamp(stampTunisia, 'tunisia')],
  ],
  {
    ride: 'camels',
    danger: { kind: 'sand', from: -1400, dark: at(darkSand, 0, 3620), water: null },
  },
);
const rainVoyage = otherWeek(
  16,
  [
    ['MCO', 'Monaco', at(monaco, 0, 2452), stamp(stampMonaco, 'monaco')],
    ['CHE', 'Switzerland', at(rainSwitzerland, 2450, 1152), stamp(stampSwitzerland, 'switzerland')],
  ],
  {
    ride: 'horses',
    danger: { kind: 'rain', from: -1400, dark: at(darkRain, 0, 3620), water: null },
  },
);

/** Back with a day off in the journal (`/voyage?dayoff`): it saved the one missed day. */
const savedVoyage: Voyage = {
  ...voyage,
  days: [
    ...voyage.days.slice(0, -1),
    {
      ...day(...GUATEMALA, stamp(stampGuatemala, 'guatemala'), at(guatemalaInk, 10_830, 3970)),
      dayOff: true,
      storm: false,
    },
  ],
  streak: 5,
  dayOffUsed: true,
};

/** The week the address asks for; null: the one it was. */
function weekFor(search: string): Voyage | null {
  const params = new URLSearchParams(search);
  switch (params.get('sunday')) {
    case 'sea':
      return seaVoyage;
    case 'sand':
      return sandVoyage;
    case 'snow':
      return snowVoyage;
    case 'rain':
      return rainVoyage;
  }
  // Two missed days are more than one day off can save: it is kept.
  if (params.get('dayoff') === '2') return { ...awayVoyage, daysOff: 1 };
  if (params.has('dayoff')) return savedVoyage;
  const day = Number(params.get('day'));
  if (day >= 2 && day <= 7) return earlierVoyage(day);
  return params.has('missed') ? awayVoyage : null;
}

/** Whether the address asks for one of the made-up weeks. */
export const asksForTrial = (search: string) => weekFor(search) !== null;

export function createTrialVoyageApi(): VoyageApi & Required<Pick<VoyageApi, 'arrive'>> {
  let week = voyage;
  let asked = '';
  return {
    voyage: () => {
      const { search } = window.location;
      const other = search === asked ? null : weekFor(search);
      if (other) {
        week = other;
        asked = search;
      }
      return Promise.resolve(week);
    },
    dayOffSeen: () => {
      week = { ...week, dayOffUsed: false };
    },
    stormsSeen: () => {
      week = { ...week, days: week.days.map((day) => ({ ...day, storm: false })) };
    },
    round: () => Promise.reject(new Error('A made-up week has no round')),
    finish: () => Promise.reject(new Error('A made-up week has no round')),
    arrive: async (username) => {
      const { trialArrival } = await import('./trialArrival');
      const arrival = trialArrival(username, week);
      week = { ...week, arrival };
      return arrival;
    },
  };
}
