import type { AnswerMethod, AnswerRecord, Question } from '../game/engine/types';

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
  /**
   * The mist the crew rides through on its way here, see-through and in front of it. Null for none,
   * and for a missed day, whose ink lines have it.
   */
  veil: JourneyPicture | null;
  missed: boolean;
  /** Missed, but a day off was used for it: the voyage goes on. */
  dayOff: boolean;
  /** Missed, but the player hadn't joined yet. */
  early?: boolean;
  /** Missed, and the player hasn't opened the journal since: a storm lies there. */
  storm?: boolean;
  /** Pressed into the journal that day; in grey for a missed one. */
  stamp: VoyageStamp;
}

/** What the player travels with. */
export type Ride = 'boat' | 'camels' | 'car' | 'horses' | 'sledge';

/**
 * What carries the crew on a few days only, so its pictures come with the day (ADRs 0084, 0086). A stop or
 * stretch with one has no `ride`: a page from before there were any lets the crew walk there.
 */
export interface Craft {
  /** `pack`: a yak with bags that walks in front of the crew, and carries nobody (ADR 0084). */
  kind: 'balloon' | 'pack' | 'reindeer' | 'steamer' | 'submarine' | 'train' | 'yaks';
  /** Without the crew, standing still. */
  url: string;
  /**
   * For a balloon and a train the crew in it, to lay over that. For the others (`steps` in
   * `CRAFTS`) six pictures of it on its way, crew and all, below each other.
   */
  crewUrl: string;
  /** Of a train: its smoke isn't seen in here. */
  tunnel?: { from: number; to: number };
  /** Of a submarine that dives: what lies under the painting, seen only while it is down there. */
  reef?: JourneyPicture;
}

/** A place on the painting with a ride, or with the crew on foot (null). */
export interface Stop {
  ride: Ride | null;
  craft?: Craft;
  /** Its middle. */
  at: number;
}

/** A part of a day's journey with one ride, or on foot (null). */
export interface Stretch {
  ride: Ride | null;
  craft?: Craft;
  from: number;
  /** The same as `from` on foot: the crew walks between the rides by itself. */
  to: number;
  /** For a boat: where the crew stands on the dock before it steps aboard, and after. */
  aboard?: number;
  ashore?: number;
  /** How fast the crew walks to it, in px a second, if not as usual. */
  pace?: number;
  /** What walks in front of the crew on its way to here, and stays where it ends. */
  pack?: { craft: Craft; from: number; to: number }[];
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
  /** Shared with as good a round; left out: its place in the list. */
  rank?: number;
  username: string;
  score: number;
  durationMs: number;
  you: boolean;
  /** A logged-out player, who just finished: the round isn't saved. */
  guest?: boolean;
}

/** One of the ten questions of the day's round, by the country that was asked. */
export interface VoyageAnswer {
  /** A `Country.id`. */
  countryId: string;
  right: boolean;
}

/** The voyage. Until today's round is finished it says nothing about today's country. */
export interface Voyage {
  /** The day it is about, YYYY-MM-DD: today, or yesterday right after a round past midnight. */
  date: string;
  /** What the first day sets out from. */
  before: JourneyPicture[];
  /** The same in ink lines only, for a player who missed the first day; null for the others. */
  beforeInk: JourneyPicture | null;
  /** The days of the voyage so far, oldest first, also those before the player joined. */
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
  /** The voyage's first day (YYYY-MM-DD), and how many days it has. The same for everyone. */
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
  /** What the crew passes behind on the way, like trees: only there while it travels. */
  front?: JourneyPicture;
  /** Where the crew walks if not at the usual height: points, straight between them. */
  ground?: [x: number, y: number][];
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

/** The leaderboard's painting, by the kind of country (`screens/voyage/scenes.ts`). */
export type BoardScene = 'city' | 'desert' | 'grass' | 'jungle' | 'mountains' | 'sea' | 'snow';

/** A question of the day's round: each has a game and an answer method of its own. */
export interface VoyageQuestion extends Question {
  modeId: string;
  method: AnswerMethod;
}

/** The day's round, the same for everyone. */
export interface VoyageRound {
  /** YYYY-MM-DD */
  date: string;
  /** When it can be finished at the latest, in ms: an hour after the day. */
  until: number;
  questions: VoyageQuestion[];
}

/** A finished round to send: the server works out the score. */
export interface FinishedVoyageRound {
  date: string;
  startedAt: number;
  finishedAt: number;
  answers: readonly AnswerRecord[];
}

/**
 * The Daily voyage's endpoints (ADR 0068). An interface so tests can pass their own; the app
 * uses `voyageApi`. Errors are `ApiError`s.
 */
export interface VoyageApi {
  /** The voyage today; null when there is none. */
  voyage(): Promise<Voyage | null>;
  round(): Promise<VoyageRound>;
  /**
   * Finishes a day's round: that day's voyage, with the arrival. It is saved for a logged-in
   * player; for one who finished that day before, the first round counts.
   * `again`: the server has answered this round before, so it isn’t counted twice (ADR 0070).
   */
  finish(round: FinishedVoyageRound, again?: boolean): Promise<Voyage>;
  /** The player has seen the day off that was used for this day (YYYY-MM-DD). */
  dayOffSeen(date: string): void;
  /** The player has seen the storms of the days missed up to this one (YYYY-MM-DD). */
  stormsSeen(date: string): void;
  /** Only the made-up weeks have it: arrives without a round. */
  arrive?(username: string | null): Promise<VoyageArrival>;
}
