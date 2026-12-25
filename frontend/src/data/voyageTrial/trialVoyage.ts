import type {
  JourneyPicture,
  Voyage,
  VoyageStamp,
  VoyageApi,
  VoyageDay,
  VoyageEntry,
} from '../voyage';
import canadaInk from './canada-ink.webp';
import canada from './canada.webp';
import iceland from './iceland.webp';
import irelandInk from './ireland-ink.webp';
import ireland from './ireland.webp';
import norway from './norway.webp';
import stampCanada from './stamp-canada.webp';
import stampIceland from './stamp-iceland.webp';
import stampNorway from './stamp-norway.webp';
import stampUk from './stamp-uk.webp';
import stampUsa from './stamp-usa.webp';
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
  day('2027-01-01', 'NOR', 'Norway', at(norway, 0, 1502), { url: stampNorway, width: 45 }),
  day('2027-01-02', 'GBR', 'United Kingdom', at(uk, 1500, 1302), { url: stampUk, width: 28 }),
  day('2027-01-03', 'IRL', 'Ireland', at(ireland, 2800, 1262), null, at(irelandInk, 2540, 1850)),
  day('2027-01-04', 'ISL', 'Iceland', at(iceland, 4060, 1692), { url: stampIceland, width: 46 }),
];
const CANADA = ['2027-01-05', 'CAN', 'Canada', at(canada, 5750, 2812)] as const;
const USA = ['2027-01-06', 'USA', 'United States', at(usa, 8560, 1540)] as const;

const voyage: Voyage = {
  days: [
    ...norwayToIceland,
    day(...CANADA, { url: stampCanada, width: 52 }),
    day(...USA, { url: stampUsa, width: 52 }),
  ],
  streak: 3,
  edge: 9660,
  boat: 9560,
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
    day(...CANADA, null, at(canadaInk, 5490, 3330)),
    day(...USA, null, at(usaInk, 8300, 1660)),
  ],
  streak: 0,
};

export function createTrialVoyageApi(): VoyageApi {
  let week = voyage;
  return {
    voyage: () => {
      const away = new URLSearchParams(window.location.search).has('missed');
      if (away && !week.arrival) week = awayVoyage;
      return Promise.resolve(week);
    },
    arrive: async (username) => {
      const { trialArrival } = await import('./trialArrival');
      const arrival = trialArrival(username, week.streak + 1);
      week = { ...week, arrival };
      return arrival;
    },
  };
}
