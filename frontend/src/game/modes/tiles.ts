import { capitalMode } from './capital/mode';
import { capitalCountryMode } from './capital-country/mode';
import { flagNameMode } from './flag-name/mode';
import { flagPickMode } from './flag-pick/mode';
import { mapClickMode } from './map-click/mode';
import type { GameMode } from './types';

/**
 * How the home page shows the games (ADR 0018, Screens; ADR 0024): in groups of tiles,
 * one tile per game, the two directions of a question on one tile (backlog item 7). The
 * modes and their ids stay as they are; a start screen's "Question" row picks one of a
 * tile's modes.
 */

/** The atlas tints (`--tint-*` in index.css), like countries on a political map. */
export type Tint = 'rose' | 'ochre' | 'sage' | 'lilac';

/**
 * What a tile's small drawing shows, for the region chosen on the home page (the
 * countries and flags per region are in `screens/home/tileSamples.ts`): a country among
 * its neighbours, the region's capitals, or three of its flags.
 */
export type TilePicture = { kind: 'map' } | { kind: 'capital' } | { kind: 'flags' };

/**
 * The start screen's layout (ADR 0018, Screens): "sheet and globe", the corner globe
 * turning to the chosen region and tinting its countries or marking its capitals; or
 * "specimen", a sample question beside the choices.
 */
export type StartLayout = { kind: 'globe'; marks: 'countries' | 'capitals' } | { kind: 'specimen' };

export interface TileGroup {
  id: string;
  /** The group's heading on the home page. */
  label: string;
}

export interface GameTile {
  /** Stable; not in any URL (a start screen is a mode's, `/games/:modeId`). */
  id: string;
  title: string;
  group: TileGroup;
  /** Neighbouring tiles never share one (tested). */
  tint: Tint;
  picture: TilePicture;
  start: StartLayout;
  /** The tile's modes, the one a tile opens first. Every mode is on exactly one tile. */
  modes: readonly [GameMode, ...GameMode[]];
}

const MAP_MODES: TileGroup = { id: 'map', label: 'Map modes' };
const CAPITALS_AND_FLAGS: TileGroup = { id: 'capitals-flags', label: 'Capitals and flags' };

/** Every tile, in home page order; a group's tiles stay together. New kinds of games get new groups. */
export const gameTiles: readonly GameTile[] = [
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
];

/** The groups, in home page order, each with its tiles. */
export function tileGroups(): { group: TileGroup; tiles: GameTile[] }[] {
  const groups: { group: TileGroup; tiles: GameTile[] }[] = [];
  for (const tile of gameTiles) {
    const last = groups.at(-1);
    if (last?.group.id === tile.group.id) last.tiles.push(tile);
    else groups.push({ group: tile.group, tiles: [tile] });
  }
  return groups;
}

/** The tile a mode is on; undefined for an unknown mode. */
export function tileOf(modeId: string | undefined): GameTile | undefined {
  return gameTiles.find((tile) => tile.modes.some((mode) => mode.id === modeId));
}
