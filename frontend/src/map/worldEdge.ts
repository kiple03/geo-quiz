/**
 * Where the flat world is cut (ADR 0043), in degrees of longitude: in the Bering Strait,
 * between Russia and Alaska, where no country's land but Antarctica's lies across it. The
 * map's files have every part of a country between this and 360° further east, so a longitude
 * there can be more than 180. Shared with `data/build.ts`.
 */
export const WORLD_WEST = -168.6;
export const WORLD_EAST = WORLD_WEST + 360;

/** A longitude between `WORLD_WEST` and `WORLD_EAST`, as the map's files have it. */
export const toWorldLon = (lon: number) =>
  lon < WORLD_WEST ? lon + 360 : lon >= WORLD_EAST ? lon - 360 : lon;

/** A longitude between -180 and 180. */
export const toCommonLon = (lon: number) => (lon > 180 ? lon - 360 : lon < -180 ? lon + 360 : lon);
