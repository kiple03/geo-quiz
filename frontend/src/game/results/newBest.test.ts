import type { SettingsBest } from '../../data/rounds';
import { defaultRoundConfig, type RoundResult } from '../engine/types';
import { newBest } from './newBest';

const result = (score: number, ms: number): RoundResult => ({
  config: defaultRoundConfig('capital', 'pick'),
  answers: [],
  score,
  total: 10,
  startedAt: 0,
  finishedAt: ms,
  durationMs: ms,
});

const best = (score: number, ms: number, id = 'old'): SettingsBest => ({
  modeId: 'capital',
  method: 'pick',
  regions: [],
  territories: false,
  played: 3,
  perfect: 0,
  best: {
    id,
    modeId: 'capital',
    method: 'pick',
    regions: [],
    territories: false,
    score,
    total: 10,
    startedAt: 1000,
    finishedAt: 1000 + ms,
    durationMs: ms,
    savedAt: 5000,
  },
});

describe('newBest', () => {
  it('is a new best score when more are right, whatever the time', () => {
    expect(newBest('new', result(8, 90_000), best(7, 30_000))).toMatchObject({ kind: 'score' });
  });

  it('is a new best time with the same score in fewer tenths', () => {
    expect(newBest('new', result(10, 41_300), best(10, 43_700))).toMatchObject({
      kind: 'time',
      tenthsFaster: 24,
    });
  });

  it('is none for the same time as shown, a slower one or a lower score', () => {
    // 41.26 s and 41.34 s both show as 0:41.3.
    expect(newBest('new', result(10, 41_260), best(10, 41_340))).toBeNull();
    expect(newBest('new', result(10, 45_000), best(10, 43_700))).toBeNull();
    expect(newBest('new', result(6, 10_000), best(7, 43_700))).toBeNull();
  });

  it('is none for a first round, or when the best read is this round', () => {
    expect(newBest('new', result(10, 1000), undefined)).toBeNull();
    expect(newBest('new', result(10, 1000), best(9, 50_000, 'new'))).toBeNull();
  });
});
