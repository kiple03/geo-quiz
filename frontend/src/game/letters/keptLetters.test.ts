import {
  dropKeptLettersOwnedBy,
  dropSentLetters,
  endLetterGame,
  keepLetter,
  keepLetterGame,
  keptLetterGame,
  keptLetters,
} from './keptLetters';

describe('letters kept in the browser', () => {
  it('keeps the most found', () => {
    keepLetter('S', 7, undefined);
    keepLetter('S', 3, undefined);
    expect(keptLetters(undefined)).toEqual({ S: 7 });
  });

  it('gives a player their own, whatever the case, and those found while logged out', () => {
    keepLetter('S', 7, undefined);
    keepLetter('S', 9, 'Ann');
    keepLetter('Z', 1, 'Bob');
    expect(keptLetters('ann')).toEqual({ S: 9 });
    expect(keptLetters('Bob')).toEqual({ S: 7, Z: 1 });
    expect(keptLetters(undefined)).toEqual({ S: 7 });
  });

  it('drops what the server has, not what was found since', () => {
    keepLetter('S', 7, undefined);
    keepLetter('T', 2, 'Ann');
    const sent = keptLetters('Ann');
    keepLetter('T', 3, 'Ann');
    dropSentLetters(sent, 'Ann');
    expect(keptLetters('Ann')).toEqual({ T: 3 });
  });

  it('gives a new account nothing of a deleted one with its name', () => {
    keepLetter('S', 7, 'Ann');
    keepLetter('T', 2, undefined);
    keepLetterGame({ letter: 'S', found: ['ESP'] }, 'Ann');
    dropKeptLettersOwnedBy('Bob');
    expect(keptLetterGame('S', 'Ann')).toEqual(['ESP']);
    dropKeptLettersOwnedBy('ANN');
    expect(keptLetterGame('S', 'Ann')).toEqual([]);
    expect(keptLetters('Ann')).toEqual({ T: 2 });
  });

  it('counts anything it could not have written as nothing', () => {
    localStorage.setItem('geo-quiz.letters', '{"version":1,"players":{"":{"S":"x","ZZ":3,"T":4}}}');
    expect(keptLetters(undefined)).toEqual({ T: 4 });
    localStorage.setItem('geo-quiz.letters', 'nonsense');
    expect(keptLetters(undefined)).toEqual({});
  });

  it('keeps the letter being played for its player, until it ends', () => {
    keepLetterGame({ letter: 'S', found: ['ESP'] }, 'Ann');
    expect(keptLetterGame('S', 'ann')).toEqual(['ESP']);
    expect(keptLetterGame('S', 'Bob')).toEqual([]);
    expect(keptLetterGame('T', 'Ann')).toEqual([]);
    endLetterGame();
    expect(keptLetterGame('S', 'Ann')).toEqual([]);
  });
});
