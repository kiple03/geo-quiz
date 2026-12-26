import type {
  CountryPlaces,
  JourneyPicture,
  Voyage,
  VoyageAnswer,
  VoyageArrival,
  VoyageDay,
  VoyageStamp,
} from '../voyage';
import bahamasPicture from './bahamas.webp';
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
import { DAYS, TRIAL_PLAYERS, stamp } from './trialVoyage';
import usa from './snow-usa.webp';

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

type Country = Pick<VoyageArrival, 'day' | 'way' | 'docks' | 'mist' | 'view' | 'scene' | 'places'>;

const day = (
  date: string,
  countryId: string,
  name: string,
  from: number,
  picture: JourneyPicture,
  pressed: VoyageStamp,
): VoyageDay => ({
  date,
  countryId,
  name,
  from,
  picture,
  ink: null,
  missed: false,
  dayOff: false,
  stamp: pressed,
});

const onFoot = (at: number) => ({ ride: null, from: at, to: at });

/** The ways between the countries of the ordinary week, from its second day on. */
const WAYS: readonly Omit<Country, 'day' | 'places'>[] = [
  {
    way: [
      { ride: 'sledge', from: 430, to: 590 },
      { ride: 'boat', from: 1394, to: 2600, aboard: 1254 },
    ],
    docks: [{ from: 790, to: 1278, shore: 'left' }],
    mist: 3440,
    view: null,
    scene: { narrow: cityNarrow, wide: cityWide },
  },
  {
    way: [
      { ride: 'boat', from: 2600, to: 4162, ashore: 4306 },
      { ride: 'camels', from: 4960, to: 5420 },
    ],
    docks: [{ from: 4286, to: 4774, shore: 'right' }],
    mist: 6020,
    view: null,
    scene: { narrow: desertNarrow, wide: desertWide },
  },
  {
    way: [
      { ride: 'camels', from: 5420, to: 6200 },
      { ride: 'car', from: 7010, to: 7500 },
    ],
    docks: [],
    mist: 8560,
    view: null,
    scene: { narrow: grassNarrow, wide: grassWide },
  },
  {
    way: [
      { ride: 'car', from: 7500, to: 8900 },
      { ride: 'horses', from: 9290, to: 9760 },
    ],
    docks: [],
    mist: 10_440,
    view: null,
    scene: { narrow: grassNarrow, wide: grassWide },
  },
  {
    way: [{ ride: 'horses', from: 9760, to: 10_560 }, onFoot(12_470)],
    docks: [],
    mist: 12_740,
    view: null,
    scene: { narrow: grassNarrow, wide: grassWide },
  },
  {
    way: [onFoot(12_470), { ride: 'boat', from: 13_804, to: 14_990, aboard: 13_664 }],
    docks: [{ from: 13_200, to: 13_688, shore: 'left' }],
    mist: 15_660,
    // The boat and Pig Beach.
    view: 15_240,
    scene: { narrow: seaNarrow, wide: seaWide },
  },
];

/** Kenya's mountain is in its painting. */
const placesOf = (day: number): CountryPlaces =>
  DAYS[day].countryId === 'KEN'
    ? {
        landmark: { name: 'Mount Kenya', at: [37.308, -0.151] },
        seas: [{ name: 'Indian Ocean', at: [42.7, -3.7] }],
      }
    : {};

/** The country each of the made-up weeks arrives in. */
function countryOf({ days, danger, rest }: Voyage): Country {
  switch (danger?.kind) {
    case undefined: {
      const way = WAYS[days.length - 1];
      return days.length === DAYS.length
        ? { ...way, ...bahamas }
        : { ...way, day: DAYS[days.length], places: placesOf(days.length) };
    }
    case 'sea':
      return {
        ...WAYS[5],
        ...bahamas,
        way: [{ ride: 'boat', from: rest.at, to: 14_990 }],
        docks: [],
      };
    case 'snow':
      return {
        day: day(
          '2027-01-06',
          'USA',
          'United States',
          5790,
          at(usa, 5790, 2060),
          stamp(stampUsa, 'usa', 45),
        ),
        way: [
          { ride: 'sledge', from: rest.at, to: 4517 },
          { ride: 'boat', from: 5321, to: 6160, aboard: 5181 },
        ],
        docks: [{ from: 4717, to: 5205, shore: 'left' }],
        mist: 7450,
        view: 6810,
        scene: { narrow: cityNarrow, wide: cityWide },
        places: {},
      };
    case 'sand':
      return {
        day: day(
          '2027-01-15',
          'LBY',
          'Libya',
          3600,
          at(libya, 3600, 1600),
          stamp(stampLibya, 'libya'),
        ),
        way: [{ ride: 'camels', from: rest.at, to: 4180 }],
        docks: [],
        mist: 4800,
        view: 4560,
        scene: { narrow: desertNarrow, wide: desertWide },
        places: {},
      };
    case 'rain':
      return {
        day: day(
          '2027-01-18',
          'LIE',
          'Liechtenstein',
          3600,
          at(liechtenstein, 3600, 1600),
          stamp(stampLiechtenstein, 'liechtenstein'),
        ),
        way: [{ ride: 'horses', from: rest.at, to: 4180 }],
        docks: [],
        mist: 4800,
        view: 4600,
        scene: { narrow: grassNarrow, wide: grassWide },
        places: {},
      };
  }
}

const bahamas: Pick<Country, 'day' | 'places'> = {
  day: {
    date: '2027-01-07',
    countryId: 'BHS',
    name: 'The Bahamas',
    from: 14_320,
    // From where its colours begin in the sea.
    picture: { url: bahamasPicture, from: 13_740, width: 2320 },
    ink: null,
    missed: false,
    dayOff: false,
    stamp: stamp(stampBahamas, 'bahamas'),
  },
  places: {
    landmark: { name: 'Pig Beach', at: [-76.46, 24.18] },
    seas: [{ name: 'Atlantic Ocean', at: [-75.65, 26.4] }],
  },
};

/** The stand-in round's answers before the day's country. */
const ANSWERS: readonly VoyageAnswer[] = [
  { countryId: 'NOR', name: 'Norway', right: true },
  { countryId: 'PER', name: 'Peru', right: true },
  { countryId: 'MNG', name: 'Mongolia', right: true },
  { countryId: 'GHA', name: 'Ghana', right: false },
  { countryId: 'NPL', name: 'Nepal', right: true },
  { countryId: 'CUB', name: 'Cuba', right: true },
  { countryId: 'PRT', name: 'Portugal', right: true },
  { countryId: 'TCD', name: 'Chad', right: false },
  { countryId: 'JPN', name: 'Japan', right: true },
];

export function trialArrival(username: string | null, voyage: Voyage): VoyageArrival {
  const country = countryOf(voyage);
  const { countryId, name } = country.day;
  const answers = [...ANSWERS, { countryId, name, right: true }];
  const score = answers.filter(({ right }) => right).length;
  const you = { username: username ?? 'You', score, durationMs: 64_300, you: true };
  return {
    ...country,
    answers,
    score,
    durationMs: you.durationMs,
    streak: voyage.streak + 1,
    daysOff: Math.min(2, voyage.daysOff + (voyage.danger ? 1 : 0)),
    nextAt: nextMidnight(Date.now()),
    board: [...TRIAL_PLAYERS.slice(0, 3), you, ...TRIAL_PLAYERS.slice(3)],
  };
}
