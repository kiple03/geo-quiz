import { findGameMode, gameModes } from './registry';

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

  it('finds a mode by id', () => {
    expect(findGameMode('map-click')?.id).toBe('map-click');
  });

  it('returns undefined for an unknown or missing id', () => {
    expect(findGameMode('nope')).toBeUndefined();
    expect(findGameMode(undefined)).toBeUndefined();
  });
});
