import type { JourneyPicture, Voyage, VoyageApi, VoyageDay, VoyageEntry } from '../voyage';
import canada from './canada.webp';
import iceland from './iceland.webp';
import irelandInk from './ireland-ink.webp';
import ireland from './ireland.webp';
import norway from './norway.webp';
import uk from './uk.webp';
import usa from './usa.webp';

/**
 * A made-up voyage to try the page with: no server, no round, and it starts again on every
 * visit. The arrival is a chunk of its own, loaded once the round is finished, as the real one
 * will be an answer from the server.
 */
const at = (url: string, from: number, width: number): JourneyPicture => ({ url, from, width });

const day = (
  date: string,
  countryId: string,
  name: string,
  picture: JourneyPicture,
  ink: JourneyPicture | null = null,
): VoyageDay => ({
  date,
  countryId,
  name,
  from: picture.from,
  picture,
  ink,
  missed: ink !== null,
});

export const TRIAL_PLAYERS: readonly VoyageEntry[] = [
  { username: 'Nora', score: 10, durationMs: 58_200, you: false },
  { username: 'Jonas', score: 10, durationMs: 71_700, you: false },
  { username: 'Ida', score: 9, durationMs: 55_900, you: false },
  { username: 'Signe', score: 8, durationMs: 80_100, you: false },
];

// A picture is 2 px wider than its day, under the next one, so no seam shows. The last one
// ends in its own scene, so it shows nothing of today's country.
const voyage: Voyage = {
  days: [
    day('2027-01-01', 'NOR', 'Norway', at(norway, 0, 1502)),
    day('2027-01-02', 'GBR', 'United Kingdom', at(uk, 1500, 1302)),
    day('2027-01-03', 'IRL', 'Ireland', at(ireland, 2800, 1262), at(irelandInk, 2540, 1850)),
    day('2027-01-04', 'ISL', 'Iceland', at(iceland, 4060, 1692)),
    day('2027-01-05', 'CAN', 'Canada', at(canada, 5750, 2812)),
    day('2027-01-06', 'USA', 'United States', at(usa, 8560, 1540)),
  ],
  streak: 3,
  edge: 9660,
  boat: 9560,
  board: [...TRIAL_PLAYERS],
};

export const trialVoyageApi: VoyageApi = {
  voyage: () => Promise.resolve(voyage),
  arrive: async (username) => (await import('./trialArrival')).trialArrival(username),
};
