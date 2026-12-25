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
}

export interface VoyageEntry {
  username: string;
  score: number;
  durationMs: number;
  you: boolean;
}

/** The voyage before today's round. It says nothing about today's country. */
export interface Voyage {
  /** The days behind the player, oldest first. */
  days: VoyageDay[];
  /** Days in a row, today not counted. */
  streak: number;
  /** Where the painting ends for now: today's country begins here. */
  edge: number;
  /** Where the boat waits. */
  boat: number;
  board: VoyageEntry[];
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
  stamp: string;
  score: number;
  durationMs: number;
  streak: number;
  /** When the next voyage starts, in ms. */
  nextAt: number;
  board: VoyageEntry[];
  /** The leaderboard's painting, by the kind of country. */
  scene: string;
  atlas: AtlasFacts;
}

export interface VoyageApi {
  voyage(): Promise<Voyage>;
  /** Finishes today's round. */
  arrive(username: string | null): Promise<VoyageArrival>;
}
