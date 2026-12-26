/**
 * The Daily voyage: everyone travels the same route round the world, a country a day, and the
 * day's round ends in the country they arrive in. The journey is one long painting seen from
 * the side; places on it are in its own pixels, from its left end, and it is `JOURNEY_HEIGHT`
 * of them high.
 */
export const JOURNEY_HEIGHT = 800;

/** A piece of the painting. */
export interface JourneyPicture {
  url: string;
  /** Its left edge on the painting. */
  from: number;
  width: number;
}

/** A country's stamp in one ink, as pressed into the journal. */
export interface VoyageStamp {
  url: string;
  /** In percent of a page's width: a tall stamp is narrower. */
  width: number;
  /** Its shape, for the red line to end at: points in widths of the picture, from its middle. */
  outline: readonly (readonly number[])[];
}

export interface VoyageDay {
  /** YYYY-MM-DD. */
  date: string;
  /** A `Country.id`. */
  countryId: string;
  /** As on the journey, e.g. "The Bahamas". */
  name: string;
  /** Where the country begins on the painting. */
  from: number;
  picture: JourneyPicture;
  /** The same piece in ink lines only, for a day the player missed; null for the others. */
  ink: JourneyPicture | null;
  missed: boolean;
  /** Missed, but a day off was used for it: the voyage goes on. */
  dayOff: boolean;
  /** Pressed into the journal that day; null for a missed one. */
  stamp: VoyageStamp | null;
}

/** What the player travels with. */
export type Ride = 'boat' | 'camels' | 'car' | 'horses' | 'sledge';

/** A place on the painting with a ride, or with the crew on foot (null). */
export interface Stop {
  ride: Ride | null;
  /** Its middle. */
  at: number;
}

/** A part of a day's journey with one ride, or on foot (null). */
export interface Stretch {
  ride: Ride | null;
  from: number;
  /** The same as `from` on foot: the crew walks between the rides by itself. */
  to: number;
  /** For a boat: where the crew stands on the dock before it steps aboard, and after. */
  aboard?: number;
  ashore?: number;
}

/** A dock in the painting, a little higher than the ground, with its shore on one side. */
export interface Dock {
  from: number;
  to: number;
  shore: 'left' | 'right';
}

/**
 * A Sunday's danger lies over the voyage until the round is done: a storm at sea, a sandstorm, a
 * snowstorm, or rain over any other land. It follows yesterday's country, never today's.
 */
export interface VoyageDanger {
  kind: 'sea' | 'sand' | 'snow' | 'rain';
  /** Where it begins on the painting; the days before are clear. */
  from: number;
  /** The painting under it, as far as the player knows it. */
  dark: JourneyPicture;
  /** Where its waves begin, coming up over the shore; only at sea. */
  water: number | null;
}

export interface VoyageEntry {
  username: string;
  score: number;
  durationMs: number;
  you: boolean;
}

/** One of the ten questions of the day's round, by the country that was asked. */
export interface VoyageAnswer {
  /** A `Country.id`. */
  countryId: string;
  name: string;
  right: boolean;
}

/** The voyage. Until today's round is finished it says nothing about today's country. */
export interface Voyage {
  /** The days behind the player, oldest first. */
  days: VoyageDay[];
  /** Days in a row, today not counted (the arrival's `streak` does). */
  streak: number;
  /** Where the crew rests: in yesterday's country, on the ride it came with. */
  rest: Stop;
  /** The rides it left on the way. */
  left: Stop[];
  /** The mist (or a Sunday's danger) begins here, before anything that tells of the next ride. */
  mist: number;
  /** Only on a Sunday. */
  danger: VoyageDanger | null;
  /** The days off the player has: each saves the voyage when one day is missed. */
  daysOff: number;
  /** The last day behind the player was saved by a day off, and they haven't seen it yet. */
  dayOffUsed: boolean;
  board: VoyageEntry[];
  /** Today's country and result, once the round is finished. */
  arrival: VoyageArrival | null;
  /** The whole voyage: its first day (YYYY-MM-DD) and how many days it has. */
  start: string;
  length: number;
}

/** Names on the map of the country's page that its data doesn't have; most have none. */
export interface CountryPlaces {
  /** The place in the painting. */
  landmark?: { name: string; at: [number, number] };
  seas?: { name: string; at: [number, number] }[];
}

/** What finishing the round gives. Only then may the browser know today's country. */
export interface VoyageArrival {
  day: VoyageDay;
  /** The way there, from where the crew rested. It rests again at the end of the last stretch. */
  way: Stretch[];
  docks: Dock[];
  /** The mist begins here now. */
  mist: number;
  /** The middle of what the player sees at the end; null: the crew. */
  view: number | null;
  /** One more than before after a Sunday's round, up to two. */
  daysOff: number;
  /** In the order they were asked; the day's country is the last. */
  answers: VoyageAnswer[];
  score: number;
  durationMs: number;
  streak: number;
  /** When the next voyage starts, in ms. */
  nextAt: number;
  board: VoyageEntry[];
  /** The leaderboard's painting, by the kind of country. */
  scene: BoardScene;
  /** For its page, whose facts are loaded only then too (`data/countryFacts.ts`). */
  places: CountryPlaces;
}

/** A painting for the leaderboard: twice as wide as high for a phone, five times for a wide screen. */
export interface BoardScene {
  narrow: string;
  wide: string;
}

export interface VoyageApi {
  voyage(): Promise<Voyage>;
  /** Finishes today's round. */
  arrive(username: string | null): Promise<VoyageArrival>;
  /** The player has seen the day off that was used. */
  dayOffSeen(): Promise<void>;
}
