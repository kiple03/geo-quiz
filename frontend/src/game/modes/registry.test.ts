import { findGameMode, gameModes } from './registry';
import { gameTiles, homeTiles, tileGroups, tileOf } from './tiles';

describe('game mode registry', () => {
  it('has unique, URL-safe mode ids', () => {
    const ids = gameModes.map((mode) => mode.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('gives every mode at least one answer method, none twice (ADR 0022)', () => {
    for (const { id, answerMethods } of gameModes) {
      expect(answerMethods.length, id).toBeGreaterThan(0);
      expect(new Set(answerMethods).size, id).toBe(answerMethods.length);
    }
  });

  it('can match typed answers in every mode that offers typing (ADR 0023)', () => {
    for (const mode of gameModes) {
      expect(mode.matchTyped !== undefined, mode.id).toBe(mode.answerMethods.includes('type'));
    }
  });

  it('describes a round for every answer method a mode offers, and no other', () => {
    for (const { id, answerMethods, descriptions } of gameModes) {
      expect(Object.keys(descriptions).sort(), id).toEqual([...answerMethods].sort());
    }
  });

  it('puts every mode on exactly one tile (backlog item 7)', () => {
    const onTiles = gameTiles.flatMap((tile) => tile.modes.map((mode) => mode.id));
    expect(onTiles.sort()).toEqual(gameModes.map((mode) => mode.id).sort());
    expect(tileOf('capital-country')?.id).toBe('capitals');
    expect(tileOf('nope')).toBeUndefined();
  });

  it("keeps a group's tiles together and never tints neighbouring tiles alike", () => {
    const groups = tileGroups().map(({ group }) => group.id);
    expect(new Set(groups).size).toBe(groups.length);
    for (let i = 1; i < homeTiles.length; i++) {
      expect(homeTiles[i].tint, homeTiles[i].id).not.toBe(homeTiles[i - 1].tint);
    }
  });

  it('puts Fill the map second under "Map modes" (ADR 0044)', () => {
    const [maps] = tileGroups();
    expect(maps.group.label).toBe('Map modes');
    expect(maps.tiles.map((tile) => tile.title)).toEqual(['Find the country', 'Fill the map']);
    expect(maps.tiles[1].tint).toBe('lilac');
  });

  it('finds a mode by id', () => {
    expect(findGameMode('map-click')?.id).toBe('map-click');
  });

  it('returns undefined for an unknown or missing id', () => {
    expect(findGameMode('nope')).toBeUndefined();
    expect(findGameMode(undefined)).toBeUndefined();
  });
});
