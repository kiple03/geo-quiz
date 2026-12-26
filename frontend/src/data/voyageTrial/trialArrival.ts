import type { JourneyPicture, Voyage, VoyageArrival, VoyageDay } from '../voyage';
import ink from './bahamas-ink.webp';
import strip from './bahamas-strip.webp';
import bahamas from './bahamas.webp';
import cityWide from './board-city-wide.webp';
import cityNarrow from './board-city.webp';
import desertWide from './board-desert-wide.webp';
import desertNarrow from './board-desert.webp';
import grassWide from './board-grass-wide.webp';
import grassNarrow from './board-grass.webp';
import seaWide from './board-sea-wide.webp';
import seaNarrow from './board-sea.webp';
import libya from './libya.webp';
import liechtenstein from './liechtenstein.webp';
import stampBahamas from './stamp-bahamas.webp';
import stampLibya from './stamp-libya.webp';
import stampLiechtenstein from './stamp-liechtenstein.webp';
import stampUsa from './stamp-usa.webp';
import { TRIAL_PLAYERS } from './trialVoyage';
import usa from './usa.webp';

const at = (url: string, from: number, width: number): JourneyPicture => ({ url, from, width });
const DAY_MS = 86_400_000;

/** The next midnight in Central European time, when the day changes for everyone. */
function nextMidnight(now: number): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Oslo',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return now + DAY_MS - ((part('hour') * 60 + part('minute')) * 60 + part('second')) * 1000;
}

type Country = Pick<VoyageArrival, 'day' | 'end' | 'boat' | 'ship' | 'view' | 'scene' | 'atlas'>;

const day = (
  date: string,
  countryId: string,
  name: string,
  from: number,
  picture: JourneyPicture,
  stamp: { url: string; width: number },
): VoyageDay => ({
  date,
  countryId,
  name,
  from,
  picture,
  ink: null,
  missed: false,
  dayOff: false,
  stamp,
});

/** The country each of the made-up weeks arrives in. */
function countryOf({ ride }: Voyage): Country {
  switch (ride) {
    case 'boat':
      return bahamasDay();
    case 'sledge':
      return {
        day: day('2027-01-06', 'USA', 'United States', 11_480, at(usa, 11_480, 2060), {
          url: stampUsa,
          width: 52,
        }),
        end: 13_540,
        boat: 10_355,
        ship: 11_850,
        view: 12_500,
        scene: { narrow: cityNarrow, wide: cityWide },
        atlas: null,
      };
    case 'camels':
      return {
        day: day('2027-01-17', 'LBY', 'Libya', 3600, at(libya, 3600, 1600), {
          url: stampLibya,
          width: 46,
        }),
        end: 5200,
        boat: 4180,
        ship: null,
        view: 4560,
        scene: { narrow: desertNarrow, wide: desertWide },
        atlas: null,
      };
    case 'horses':
      return {
        day: day('2027-01-24', 'LIE', 'Liechtenstein', 3600, at(liechtenstein, 3600, 1600), {
          url: stampLiechtenstein,
          width: 46,
        }),
        end: 5200,
        boat: 4180,
        ship: null,
        view: 4600,
        scene: { narrow: grassNarrow, wide: grassWide },
        atlas: null,
      };
  }
}

const bahamasDay = (): Country => ({
  day: {
    date: '2027-01-07',
    countryId: 'BHS',
    name: 'The Bahamas',
    from: 13_220,
    // From where its colours begin in the sea.
    picture: { url: bahamas, from: 13_040, width: 2320 },
    ink: { url: ink, from: 12_960, width: 2400 },
    missed: false,
    dayOff: false,
    stamp: { url: stampBahamas, width: 46 },
  },
  end: 15_360,
  boat: 14_290,
  ship: null,
  view: null,
  scene: { narrow: seaNarrow, wide: seaWide },
  atlas: {
    frame: [-81.2, 20.3, -71.6, 27.9],
    labels: [
      { text: 'Florida', at: [-81.05, 26.6] },
      { text: 'Cuba', at: [-79.4, 21.55] },
      { text: 'Atlantic Ocean', at: [-75.6, 26.6], sea: true },
    ],
    landmark: { name: 'Pig Beach', at: [-76.46, 24.18] },
    description: 'Map: the Bahamas lie between Florida and Cuba',
    facts: [
      'About *700 islands*. People live on only 30 to 40 of them.',
      'It’s flat: the highest hill is *63 metres*.',
      'At *Pig Beach*, the pigs swim out to meet the boats.',
    ],
    strip,
  },
});

export function trialArrival(username: string | null, voyage: Voyage): VoyageArrival {
  const you = { username: username ?? 'You', score: 8, durationMs: 64_300, you: true };
  return {
    ...countryOf(voyage),
    score: you.score,
    durationMs: you.durationMs,
    streak: voyage.streak + 1,
    daysOff: Math.min(2, voyage.daysOff + (voyage.danger ? 1 : 0)),
    nextAt: nextMidnight(Date.now()),
    board: [...TRIAL_PLAYERS.slice(0, 3), you, ...TRIAL_PLAYERS.slice(3)],
  };
}
