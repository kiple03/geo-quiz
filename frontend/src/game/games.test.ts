import { gameGroups, games, gameTitleAt, ownGameAt, ownGames, roundsGameOf } from './games';
import { findGameMode, gameModes } from './modes/registry';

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

  it('finds a mode by id', () => {
    expect(findGameMode('map-click')?.id).toBe('map-click');
  });

  it('returns undefined for an unknown or missing id', () => {
    expect(findGameMode('nope')).toBeUndefined();
    expect(findGameMode(undefined)).toBeUndefined();
  });
});

describe('list of games (ADR 0074)', () => {
  it('has unique ids, and pages that are no mode’s', () => {
    expect(new Set(games.map(({ id }) => id)).size).toBe(games.length);
    const pages = [...ownGames.map(({ page }) => page), ...gameModes.map(({ id }) => id)];
    expect(new Set(pages).size).toBe(pages.length);
  });

  it("keeps a group's games together and never tints neighbours alike", () => {
    expect(gameGroups.flatMap((group) => group.games)).toEqual(games);
    for (let i = 1; i < games.length; i++) {
      expect(games[i].tint, games[i].id).not.toBe(games[i - 1].tint);
    }
  });

  it('has the groups and games of the home page (ADRs 0069, 0076, 0080)', () => {
    expect(gameGroups.map(({ group, games }) => [group.label, games.map((g) => g.title)])).toEqual([
      ['Main games', ['Find the country', 'Fill the map', 'Capitals', 'Flags', 'Outlines']],
      ['Other modes', ['States and counties', 'A to Z', 'Find the city', 'Overland']],
    ]);
  });

  it('finds the game of a page', () => {
    expect(roundsGameOf('capital-country')?.id).toBe('capitals');
    expect(roundsGameOf('fill-the-map')).toBeUndefined();
    expect(ownGameAt('fill-the-map')?.id).toBe('fill');
    expect(ownGameAt('capital')).toBeUndefined();
  });

  it('names a page after its mode, or after a game of its own', () => {
    expect(gameTitleAt('capital-country')).toBe(findGameMode('capital-country')?.title);
    expect(gameTitleAt('states-and-counties')).toBe('States and counties');
    expect(gameTitleAt('nope')).toBeUndefined();
    expect(gameTitleAt(undefined)).toBeUndefined();
  });
});
