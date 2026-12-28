import { AREAS_ID, AREAS_TITLE } from './areas/areaGames';
import { FILL_ID, FILL_TITLE } from './fill/fillSettings';
import { capitalMode } from './modes/capital/mode';
import { capitalCountryMode } from './modes/capital-country/mode';
import { flagNameMode } from './modes/flag-name/mode';
import { flagPickMode } from './modes/flag-pick/mode';
import { mapClickMode } from './modes/map-click/mode';
import { outlineNameMode } from './modes/outline-name/mode';
import { outlinePickMode } from './modes/outline-pick/mode';
import type { GameMode } from './modes/types';

/**
 * Every game (ADR 0074): the pages read this list, and name no game themselves. It says what a
 * game is, not how it is drawn: a game of its own has its parts on the pages in
 * `screens/gameParts.ts` and its screens in `app/gameScreens.ts`, and every game a picture in
 * `screens/leaderboard/scenes/pictures.ts`. The typecheck fails while one of them is missing.
 */

/** The atlas tints (`--tint-*` in index.css), like countries on a political map. */
export type Tint = 'rose' | 'ochre' | 'sage' | 'lilac' | 'amber' | 'sky';

/**
 * What a home tile's small drawing shows, for the region chosen on the home page (the
 * countries and flags per region are in `screens/home/tileSamples.ts`): a country among
 * its neighbours, the region's capitals, three of its flags, or a country's shape.
 */
export type TilePicture =
  | { kind: 'map' }
  | { kind: 'capital' }
  | { kind: 'flags' }
  | { kind: 'outline' }
  /** Fill the map: the region's map, some countries hatched (ADR 0044). */
  | { kind: 'fill' };

/**
 * The start screen's layout (ADR 0018, Screens): "sheet and globe", the corner globe
 * turning to the chosen region and tinting its countries or marking its capitals; or
 * "specimen", a sample question beside the choices.
 */
export type StartLayout = { kind: 'globe'; marks: 'countries' | 'capitals' } | { kind: 'specimen' };

export interface GameGroup {
  id: string;
  /** The group's heading on the home page and My scores. */
  label: string;
}

interface GameBase {
  /** Stable, and in no URL: a game's pages are its modes' (`/games/:modeId`) or its `page`. */
  id: string;
  title: string;
  group: GameGroup;
  /** Neighbouring games never share one (tested). */
  tint: Tint;
  /**
   * A game on something else than the world's countries (ADR 0069): on the leaderboards it has
   * no mountain, and is under its group's heading, after the others.
   */
  apart?: true;
}

/** A game played in rounds of questions: one mode, or the two directions of a question. */
interface RoundsGameEntry extends GameBase {
  picture: TilePicture;
  start: StartLayout;
  /** The game's modes, the one its tile opens first. */
  modes: readonly [GameMode, ...GameMode[]];
}

/** A game of its own, with screens and results of its own (ADRs 0047, 0069). */
interface OwnGameEntry extends GameBase {
  /** Its id in URLs (`/games/…`, `/play/…`, `/scores/…`, `/leaderboard/…`) and in the statistics. */
  page: string;
  /** Whether its pages are about a region of the world, in their URL as `?region=`. */
  regions: boolean;
}

const MAP_MODES: GameGroup = { id: 'map', label: 'Map modes' };
const CAPITALS_AND_FLAGS: GameGroup = { id: 'capitals-flags', label: 'Capitals and flags' };
const OTHER_MODES: GameGroup = { id: 'other', label: 'Other modes' };

/** In the home page's order; a group's games stay together. */
const LIST = [
  {
    id: 'country',
    title: 'Find the country',
    group: MAP_MODES,
    tint: 'rose',
    picture: { kind: 'map' },
    start: { kind: 'globe', marks: 'countries' },
    modes: [mapClickMode],
  },
  {
    id: 'fill',
    title: FILL_TITLE,
    group: MAP_MODES,
    tint: 'lilac',
    page: FILL_ID,
    regions: true,
  },
  {
    id: 'capitals',
    title: 'Capitals',
    group: CAPITALS_AND_FLAGS,
    tint: 'sage',
    picture: { kind: 'capital' },
    start: { kind: 'globe', marks: 'capitals' },
    modes: [capitalMode, capitalCountryMode],
  },
  {
    id: 'flags',
    title: 'Flags',
    group: CAPITALS_AND_FLAGS,
    tint: 'ochre',
    picture: { kind: 'flags' },
    start: { kind: 'specimen' },
    modes: [flagNameMode, flagPickMode],
  },
  {
    id: 'outlines',
    title: 'Outlines',
    group: OTHER_MODES,
    tint: 'amber',
    picture: { kind: 'outline' },
    start: { kind: 'specimen' },
    modes: [outlineNameMode, outlinePickMode],
  },
  {
    id: 'areas',
    title: AREAS_TITLE,
    group: OTHER_MODES,
    tint: 'sky',
    apart: true,
    page: AREAS_ID,
    regions: false,
  },
] as const satisfies readonly (RoundsGameEntry | OwnGameEntry)[];

type Listed = (typeof LIST)[number];
export type GameId = Listed['id'];
export type OwnGameId = Extract<Listed, { page: string }>['id'];

export type RoundsGame = RoundsGameEntry & { id: Exclude<GameId, OwnGameId> };
export type OwnGame = OwnGameEntry & { id: OwnGameId };
export type Game = RoundsGame | OwnGame;

export const games: readonly Game[] = LIST;

export const isOwnGame = (game: Game): game is OwnGame => 'page' in game;

export const roundsGames = games.filter((game): game is RoundsGame => !isOwnGame(game));
export const ownGames = games.filter(isOwnGame);
/** The games on the world's countries: those with a mountain on the leaderboards. */
export const worldGames = games.filter(({ apart }) => !apart);

/** The groups, in the home page's order, each with its games. */
export const gameGroups: readonly { group: GameGroup; games: readonly Game[] }[] = [
  ...new Set(games.map(({ group }) => group)),
].map((group) => ({ group, games: games.filter((game) => game.group === group) }));

export const gameOf = (id: GameId): Game => games.find((game) => game.id === id)!;

/** The game a mode belongs to; undefined for an unknown mode. */
export const roundsGameOf = (modeId: string | undefined): RoundsGame | undefined =>
  roundsGames.find((game) => game.modes.some((mode) => mode.id === modeId));

/** The game of its own on the pages with this id (`/games/<id>`, `/play/<id>`, …). */
export const ownGameAt = (page: string | undefined): OwnGame | undefined =>
  ownGames.find((game) => game.page === page);

/** The title of the game on the pages with this id, a mode's own; undefined if there is none. */
export const gameTitleAt = (page: string | undefined): string | undefined =>
  ownGameAt(page)?.title ?? roundsGameOf(page)?.modes.find((mode) => mode.id === page)?.title;
