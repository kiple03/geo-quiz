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
  /**
   * The same piece in ink lines only: for a day the player missed, and for today's country
   * before the paint comes. Null for a day with paint only.
   */
  ink: JourneyPicture | null;
  missed: boolean;
  /** Missed, but a day off was used for it: the voyage goes on. */
  dayOff: boolean;
  /** Pressed into the journal that day; null for a missed one. */
  stamp: VoyageStamp | null;
}

/** What the player travels with. */
export type Ride = 'boat' | 'camels' | 'horses' | 'sledge';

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

/** The voyage. Until today's round is finished it says nothing about today's country. */
export interface Voyage {
  /** The days behind the player, oldest first. */
  days: VoyageDay[];
  /** Days in a row, today not counted (the arrival's `streak` does). */
  streak: number;
  /** Where the painting ends for now: today's country begins here. */
  edge: number;
  /** Where the boat waits, or what the player travels with instead. */
  boat: number;
  ride: Ride;
  /** A boat that waits further on, for a ride that ends at the shore. */
  ship: number | null;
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

/** What a country's page in the atlas shows. */
export interface AtlasFacts {
  /** The map's frame: west, south, east, north. */
  frame: [number, number, number, number];
  labels: { text: string; at: [number, number]; sea?: boolean }[];
  /** The place in the painting. */
  landmark: { name: string; at: [number, number] };
  /** What the map shows, for a player who can't see it. */
  description: string;
  /** Each with the words to stress between asterisks. */
  facts: string[];
  /** A strip of the painting. */
  strip: string;
}

/** What finishing the round gives. Only then may the browser know today's country. */
export interface VoyageArrival {
  day: VoyageDay;
  /** The painting's new right end. */
  end: number;
  boat: number;
  ship: number | null;
  /** The middle of what the player sees at the end; null: just past the boat. */
  view: number | null;
  /** One more than before after a Sunday's round, up to two. */
  daysOff: number;
  score: number;
  durationMs: number;
  streak: number;
  /** When the next voyage starts, in ms. */
  nextAt: number;
  board: VoyageEntry[];
  /** The leaderboard's painting, by the kind of country. */
  scene: BoardScene;
  /** Null for a country without a page yet. */
  atlas: AtlasFacts | null;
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
