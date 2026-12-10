import type { AnswerMethod, RoundConfig, RoundResult } from './engine/types';
import { clearPendingRound, keepPendingRound, pendingRoundFor } from './pendingRound';

const KEY = 'geo-quiz.pendingRound';

const config = (
  modeId: string,
  regions: string[] = [],
  answerMethod: AnswerMethod = 'pick',
  territories = false,
): RoundConfig => ({
  modeId,
  answerMethod,
  questionCount: 10,
  autoAdvanceMs: 1000,
  regions,
  territories,
});

const result: RoundResult = {
  config: config('map-click', ['Europe']),
  answers: [
    {
      question: { targetId: 'AAA' },
      answer: 'AAA',
      correct: true,
      askedAt: 1000,
      answeredAt: 2000,
    },
    {
      question: { targetId: 'BBB', options: ['BBB', 'AAA'] },
      answer: 'AAA',
      correct: false,
      askedAt: 2200,
      answeredAt: 2500,
    },
  ],
  score: 1,
  total: 2,
  startedAt: 1000,
  finishedAt: 3000,
  durationMs: 1300,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('pendingRound', () => {
  it('gives back a kept round for the same mode and regions', () => {
    keepPendingRound('round-1', result);
    expect(pendingRoundFor(config('map-click', ['Europe']), 'ann')).toEqual({
      roundId: 'round-1',
      result,
    });
  });

  it('gives nothing for another mode, answer method, regions or territories setting', () => {
    keepPendingRound('round-1', result);
    expect(pendingRoundFor(config('capital', ['Europe']), 'ann')).toBeUndefined();
    expect(pendingRoundFor(config('map-click', ['Europe'], 'type'), 'ann')).toBeUndefined();
    expect(pendingRoundFor(config('map-click'), 'ann')).toBeUndefined();
    expect(pendingRoundFor(config('map-click', ['Europe', 'Africa']), 'ann')).toBeUndefined();
    expect(pendingRoundFor(config('map-click', ['Europe'], 'pick', true), 'ann')).toBeUndefined();
    // Still kept for its own settings.
    expect(pendingRoundFor(config('map-click', ['Europe']), 'ann')?.roundId).toBe('round-1');
  });

  it('keeps one round: a newer one replaces it', () => {
    keepPendingRound('round-1', result);
    keepPendingRound('round-2', result);
    expect(pendingRoundFor(result.config, 'ann')?.roundId).toBe('round-2');
  });

  it('clears only the given round, or any round without an id', () => {
    keepPendingRound('round-2', result);
    clearPendingRound('round-1');
    expect(pendingRoundFor(result.config, 'ann')?.roundId).toBe('round-2');
    clearPendingRound('round-2');
    expect(pendingRoundFor(result.config, 'ann')).toBeUndefined();

    keepPendingRound('round-3', result);
    clearPendingRound();
    expect(pendingRoundFor(result.config, 'ann')).toBeUndefined();
  });

  it('gives a round kept for a known player only to them, in any case', () => {
    keepPendingRound('round-1', result, 'Ann');
    expect(pendingRoundFor(result.config, 'bob')).toBeUndefined();
    expect(pendingRoundFor(result.config, 'ann')?.owner).toBe('Ann');
    expect(pendingRoundFor(result.config, 'ANN')?.roundId).toBe('round-1');
  });

  it('gives a round with no known player to whoever logs in', () => {
    keepPendingRound('round-1', result);
    expect(pendingRoundFor(result.config, 'bob')).toEqual({ roundId: 'round-1', result });
  });

  it.each([
    ['not JSON', '{oops'],
    // Version 1 had no answer method.
    ['another version', JSON.stringify({ version: 2, roundId: 'round-1', result })],
    ['no round id', JSON.stringify({ version: 3, result })],
    [
      'an owner that isn’t a name',
      JSON.stringify({ version: 3, roundId: 'round-1', result, owner: 7 }),
    ],
    [
      'an answer without a time',
      JSON.stringify({
        version: 3,
        roundId: 'round-1',
        result: { ...result, answers: [{ ...result.answers[0], answeredAt: 'soon' }] },
      }),
    ],
    [
      'a config without an answer method',
      JSON.stringify({
        version: 3,
        roundId: 'round-1',
        result: { ...result, config: { ...result.config, answerMethod: 'shout' } },
      }),
    ],
    [
      'a config without regions',
      JSON.stringify({
        version: 3,
        roundId: 'round-1',
        result: { ...result, config: { ...result.config, regions: undefined } },
      }),
    ],
    [
      'a config without the territories setting',
      JSON.stringify({
        version: 3,
        roundId: 'round-1',
        result: { ...result, config: { ...result.config, territories: undefined } },
      }),
    ],
  ])('ignores and removes a stored value with %s', (_, stored) => {
    sessionStorage.setItem(KEY, stored);
    expect(pendingRoundFor(result.config, 'ann')).toBeUndefined();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it('never throws when storage can’t be used', () => {
    const fail = () => {
      throw new DOMException('denied', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(fail);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(fail);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(fail);

    expect(() => keepPendingRound('round-1', result)).not.toThrow();
    expect(pendingRoundFor(result.config, 'ann')).toBeUndefined();
    expect(() => clearPendingRound()).not.toThrow();
    expect(() => clearPendingRound('round-1')).not.toThrow();
  });
});
