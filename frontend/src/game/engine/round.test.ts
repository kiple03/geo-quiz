import {
  answerQuestion,
  currentQuestion,
  lastAnswer,
  nextQuestion,
  pickQuestions,
  resumeRound,
  roundReducer,
  roundResult,
  score,
  startRound,
  type RoundState,
} from './round';
import { seededRng } from './random';
import type { RoundConfig } from './types';

const config: RoundConfig = {
  modeId: 'test',
  answerMethod: 'pick',
  questionCount: 2,
  autoAdvanceMs: null,
  regions: [],
  territories: false,
};
const questions = [{ targetId: 'AAA' }, { targetId: 'BBB' }];

describe('round engine', () => {
  it('plays a full round: ask, feedback, next, finish', () => {
    let state = startRound(config, questions, 1000);
    expect(state.phase).toBe('asking');
    expect(currentQuestion(state)).toEqual({ targetId: 'AAA' });

    state = answerQuestion(state, 'AAA', true, 2000);
    expect(state.phase).toBe('feedback');
    expect(lastAnswer(state)).toMatchObject({ answer: 'AAA', correct: true, answeredAt: 2000 });
    expect(currentQuestion(state)).toEqual({ targetId: 'AAA' });

    state = nextQuestion(state, 2500);
    expect(state.phase).toBe('asking');
    expect(currentQuestion(state)).toEqual({ targetId: 'BBB' });
    expect(lastAnswer(state)).toBeUndefined();

    state = answerQuestion(state, 'AAA', false, 3000);
    expect(state.phase).toBe('feedback');
    expect(roundResult(state)).toBeUndefined();

    state = nextQuestion(state, 4000);
    expect(state.phase).toBe('finished');
    expect(currentQuestion(state)).toBeUndefined();
    expect(roundResult(state)).toEqual({
      config,
      answers: [
        { question: questions[0], answer: 'AAA', correct: true, askedAt: 1000, answeredAt: 2000 },
        { question: questions[1], answer: 'AAA', correct: false, askedAt: 2500, answeredAt: 3000 },
      ],
      score: 1,
      total: 2,
      startedAt: 1000,
      finishedAt: 4000,
      // 1 s on the first question and 0.5 s on the second; the answers showing don't count.
      durationMs: 1500,
    });
  });

  it('keeps the text of a typed answer with it (ADR 0022)', () => {
    const state = answerQuestion(startRound(config, questions, 0), '', false, 1, 'Atlantis');
    expect(lastAnswer(state)).toEqual({
      question: { targetId: 'AAA' },
      answer: '',
      typed: 'Atlantis',
      correct: false,
      askedAt: 0,
      answeredAt: 1,
    });
    // Other answers have no `typed` at all, so saved rounds stay as they were.
    expect(
      answerQuestion(startRound(config, questions, 0), 'AAA', true, 1).answers[0],
    ).not.toHaveProperty('typed');
  });

  it('keeps the times in order when the device clock steps back (ADR 0026)', () => {
    let state = startRound(config, questions, 10_000);
    // Answered "before" it was asked, then the next asked "before" that answer.
    state = answerQuestion(state, 'AAA', true, 8_000);
    state = nextQuestion(state, 9_000);
    state = answerQuestion(state, 'BBB', true, 12_000);
    state = nextQuestion(state, 11_000);
    const result = roundResult(state)!;
    expect(result.answers.map((a) => [a.askedAt, a.answeredAt])).toEqual([
      [10_000, 10_000],
      [10_000, 12_000],
    ]);
    expect(result.finishedAt).toBe(12_000);
    expect(result.durationMs).toBe(2_000);
  });

  it('ignores a second answer while feedback is shown', () => {
    const answered = answerQuestion(startRound(config, questions, 0), 'AAA', true, 1);
    expect(answerQuestion(answered, 'BBB', false, 2)).toBe(answered);
    expect(score(answered)).toBe(1);
  });

  it('ignores "next" while a question is still being asked', () => {
    const state = startRound(config, questions, 0);
    expect(nextQuestion(state, 1)).toBe(state);
  });

  it('ignores answers after the round is finished', () => {
    let state: RoundState = startRound(config, [questions[0]], 0);
    state = nextQuestion(answerQuestion(state, 'AAA', true, 1), 2);
    expect(answerQuestion(state, 'AAA', true, 3)).toBe(state);
  });

  it('refuses to start a round without questions', () => {
    expect(() => startRound(config, [], 0)).toThrow(RangeError);
  });
});

describe('resumeRound (ADR 0029)', () => {
  it('leaves out the time away from a question being asked', () => {
    let state = startRound(config, questions, 1000);
    // Asked for 2 s, away for 60 s, then 1 s more.
    state = resumeRound(state, 3000, 63000);
    expect(state.askedAt).toBe(61000);
    state = answerQuestion(state, 'AAA', true, 64000);
    state = nextQuestion(state, 64500);
    state = answerQuestion(state, 'BBB', true, 65000);
    state = nextQuestion(state, 65000);
    expect(roundResult(state)?.durationMs).toBe(3000 + 500);
    // The server's order: each question asked after the answer before it.
    expect(roundResult(state)?.answers[0].askedAt).toBeGreaterThanOrEqual(1000);
  });

  it('changes nothing while an answer shows, or when the clock stepped back', () => {
    const asking = startRound(config, questions, 1000);
    const showing = answerQuestion(asking, 'AAA', true, 2000);
    expect(resumeRound(showing, 2500, 90000)).toBe(showing);
    expect(resumeRound(asking, 5000, 4000)).toBe(asking);
  });

  it('never moves a question past now, when two waits overlap', () => {
    const asked = startRound(config, questions, 1000);
    // A page left while its map was still being drawn: away 60 s, and waiting 61 s.
    const back = resumeRound(asked, 1500, 61500);
    expect(resumeRound(back, 1000, 62000).askedAt).toBe(62000);
  });

  it("is the reducer's resume action", () => {
    const state = startRound(config, questions, 1000);
    expect(roundReducer(state, { type: 'resume', leftAt: 2000, now: 7000 }).askedAt).toBe(6000);
  });
});

describe('roundReducer', () => {
  it('runs the same transitions as the functions', () => {
    let state = startRound(config, questions, 0);
    state = roundReducer(state, { type: 'answer', answer: 'AAA', correct: true, now: 1 });
    expect(state.phase).toBe('feedback');
    state = roundReducer(state, { type: 'next', now: 2 });
    expect(currentQuestion(state)).toEqual({ targetId: 'BBB' });
  });
});

describe('pickQuestions', () => {
  const ids = ['AAA', 'BBB', 'CCC', 'DDD'];

  it('picks distinct targets, at most as many as there are', () => {
    const picked = pickQuestions(ids, 3, seededRng(1)).map((q) => q.targetId);
    expect(picked).toHaveLength(3);
    expect(new Set(picked).size).toBe(3);
    expect(pickQuestions(ids, 10, seededRng(1))).toHaveLength(4);
  });

  it('is repeatable with a seeded rng', () => {
    expect(pickQuestions(ids, 4, seededRng(9))).toEqual(pickQuestions(ids, 4, seededRng(9)));
  });
});
