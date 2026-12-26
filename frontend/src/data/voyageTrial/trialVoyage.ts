import type {
  JourneyPicture,
  Voyage,
  VoyageStamp,
  VoyageApi,
  VoyageDay,
  VoyageEntry,
} from '../voyage';
import algeria from './algeria.webp';
import canadaInk from './canada-ink.webp';
import canada from './canada.webp';
import darkRain from './dark-rain.webp';
import darkSand from './dark-sand.webp';
import darkSea from './dark-sea.webp';
import darkSnow from './dark-snow.webp';
import iceland from './iceland.webp';
import irelandInk from './ireland-ink.webp';
import ireland from './ireland.webp';
import monaco from './monaco.webp';
import norway from './norway.webp';
import stampAlgeria from './stamp-algeria.webp';
import stampCanada from './stamp-canada.webp';
import stampIceland from './stamp-iceland.webp';
import stampMonaco from './stamp-monaco.webp';
import stampNorway from './stamp-norway.webp';
import stampSwitzerland from './stamp-switzerland.webp';
import stampTunisia from './stamp-tunisia.webp';
import stampUk from './stamp-uk.webp';
import stampUsa from './stamp-usa.webp';
import switzerland from './switzerland.webp';
import tunisia from './tunisia.webp';
import uk from './uk.webp';
import usaInk from './usa-ink.webp';
import usa from './usa.webp';

/**
 * A made-up voyage to try the page with: no server, no round, and it starts again when the
 * page is loaded anew. The arrival is a chunk of its own, loaded once the round is finished, as the real one
 * will be an answer from the server.
 */
const at = (url: string, from: number, width: number): JourneyPicture => ({ url, from, width });

const day = (
  date: string,
  countryId: string,
  name: string,
  picture: JourneyPicture,
  stamp: VoyageStamp | null,
  ink: JourneyPicture | null = null,
): VoyageDay => ({
  date,
  countryId,
  name,
  from: picture.from,
  picture,
  ink,
  missed: stamp === null,
  dayOff: false,
  stamp,
});

export const TRIAL_PLAYERS: readonly VoyageEntry[] = [
  { username: 'Nora', score: 10, durationMs: 58_200, you: false },
  { username: 'Jonas', score: 10, durationMs: 71_700, you: false },
  { username: 'Ida', score: 9, durationMs: 55_900, you: false },
  { username: 'Signe', score: 8, durationMs: 80_100, you: false },
];

// A picture is 2 px wider than its day, under the next one, so no seam shows. The last one
// ends in its own scene, so it shows nothing of today's country.
const norwayToIceland = [
  day('2027-01-01', 'NOR', 'Norway', at(norway, 0, 1812), { url: stampNorway, width: 45 }),
  day('2027-01-02', 'GBR', 'United Kingdom', at(uk, 1810, 1942), { url: stampUk, width: 28 }),
  day('2027-01-03', 'IRL', 'Ireland', at(ireland, 3750, 1942), null, at(irelandInk, 3490, 2530)),
  day('2027-01-04', 'ISL', 'Iceland', at(iceland, 5690, 1912), { url: stampIceland, width: 46 }),
];
const CANADA = ['2027-01-05', 'CAN', 'Canada', at(canada, 7600, 3882)] as const;
const USA = ['2027-01-06', 'USA', 'United States', at(usa, 11_480, 2060)] as const;

const voyage: Voyage = {
  days: [
    ...norwayToIceland,
    day(...CANADA, { url: stampCanada, width: 52 }),
    day(...USA, { url: stampUsa, width: 52 }),
  ],
  streak: 3,
  edge: 13_220,
  boat: 13_120,
  ride: 'boat',
  ship: null,
  danger: null,
  daysOff: 0,
  dayOffUsed: false,
  board: [...TRIAL_PLAYERS],
  arrival: null,
  start: '2027-01-01',
  length: 197,
};

/** The same week for a player who has been away for two days: `/voyage?missed`. */
const awayVoyage: Voyage = {
  ...voyage,
  days: [
    ...norwayToIceland,
    day(...CANADA, null, at(canadaInk, 7340, 4470)),
    day(...USA, null, at(usaInk, 11_220, 2320)),
  ],
  streak: 0,
};

// Sundays (`/voyage?sunday=sea`), a week for each danger.
const seaVoyage: Voyage = {
  ...voyage,
  danger: { kind: 'sea', from: 9460, dark: at(darkSea, 8900, 4400), water: 10_900 },
};
const snowVoyage: Voyage = {
  ...voyage,
  days: voyage.days.slice(0, -1),
  streak: 2,
  edge: 10_760,
  boat: 10_230,
  ride: 'sledge',
  ship: 11_000,
  danger: { kind: 'snow', from: 6110, dark: at(darkSnow, 5550, 5350), water: null },
};
const overLand = (
  first: number,
  names: readonly [id: string, name: string, picture: JourneyPicture, stamp: string][],
  danger: Pick<Voyage, 'ride' | 'danger'>,
): Voyage => ({
  ...voyage,
  days: names.map(([id, name, picture, url], i) =>
    day(`2027-01-${first + i}`, id, name, picture, { url, width: 46 }),
  ),
  start: `2027-01-${first}`,
  streak: names.length,
  edge: 3700,
  boat: 3330,
  ...danger,
});
const sandVoyage = overLand(
  15,
  [
    ['DZA', 'Algeria', at(algeria, 0, 2502), stampAlgeria],
    ['TUN', 'Tunisia', at(tunisia, 2500, 1102), stampTunisia],
  ],
  {
    ride: 'camels',
    danger: { kind: 'sand', from: -1400, dark: at(darkSand, 0, 3620), water: null },
  },
);
const rainVoyage = overLand(
  22,
  [
    ['MCO', 'Monaco', at(monaco, 0, 2452), stampMonaco],
    ['CHE', 'Switzerland', at(switzerland, 2450, 1152), stampSwitzerland],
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
    { ...day(...USA, null, at(usaInk, 11_220, 2320)), dayOff: true },
  ],
  streak: 2,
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
  return params.has('missed') ? awayVoyage : null;
}

export function createTrialVoyageApi(): VoyageApi {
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
      return Promise.resolve();
    },
    arrive: async (username) => {
      const { trialArrival } = await import('./trialArrival');
      const arrival = trialArrival(username, week);
      week = { ...week, arrival };
      return arrival;
    },
  };
}
