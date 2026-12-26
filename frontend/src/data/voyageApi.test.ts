import { voyageApi } from './voyageApi';

const fetchMock = vi.fn<typeof fetch>();
const answer = (body: unknown, status = 200) =>
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(body), {
      status,
      headers: {
        'Content-Type': status === 200 ? 'application/json' : 'application/problem+json',
      },
    }),
  );

const day = { date: '2027-01-06', missed: true, dayOff: true };
const before = {
  date: '2027-01-07',
  start: '2027-01-01',
  length: 197,
  before: [],
  days: [day],
  streak: 5,
  rest: { ride: null, at: 10 },
  left: [],
  mist: 20,
  danger: null,
  daysOff: 0,
  dayOffUsed: true,
  board: [{ rank: 1, username: 'Nora', score: 10, durationMs: 58_200, you: false }],
  arrival: null,
  nextAt: '2027-01-07T23:00:00Z',
};

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  localStorage.clear();
  document.cookie = 'XSRF-TOKEN=token-1; path=/';
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
});

describe('the voyage from the server (ADR 0068)', () => {
  it('is none when the site has none, and an error when it can’t be had', async () => {
    answer({ status: 404, title: 'Not Found' }, 404);
    expect(await voyageApi.voyage()).toBeNull();
    answer({ status: 503 }, 503);
    await expect(voyageApi.voyage()).rejects.toMatchObject({ status: 503 });
    answer({ something: 'else' });
    await expect(voyageApi.voyage()).rejects.toMatchObject({ reachedApi: false });
  });

  it('tells of a used day off until it has been seen', async () => {
    answer(before);
    expect(await voyageApi.voyage()).toMatchObject({ dayOffUsed: true, streak: 5 });
    voyageApi.dayOffSeen('2027-01-06');
    answer(before);
    expect(await voyageApi.voyage()).toMatchObject({ dayOffUsed: false });
  });

  it('has a storm for a missed day until it was seen, none for one before the player joined', async () => {
    const days = [
      { date: '2027-01-04', missed: true, dayOff: false, early: true },
      { date: '2027-01-05', missed: true, dayOff: false, early: false },
      { date: '2027-01-06', missed: true, dayOff: true, early: false },
    ];
    const storms = async () => {
      answer({ ...before, days });
      return (await voyageApi.voyage())?.days.map(({ storm }) => storm);
    };
    expect(await storms()).toEqual([false, true, false]);
    voyageApi.stormsSeen('2027-01-06');
    expect(await storms()).toEqual([false, false, false]);
  });

  it('sends a finished round, and reads the arrival of a logged-out player', async () => {
    const you = { rank: 2, username: null, score: 1, durationMs: 3000, you: true };
    answer({
      ...before,
      board: [...before.board, you],
      arrival: {
        way: [],
        answers: [
          { modeId: 'capital', targetId: 'NOR', correct: false },
          { modeId: 'map-click', targetId: 'BHS', correct: true },
        ],
        score: 1,
      },
    });
    const at = Date.UTC(2027, 0, 7, 12);
    const question = { targetId: 'NOR' };
    const { arrival } = await voyageApi.finish({
      date: '2027-01-07',
      startedAt: at,
      finishedAt: at + 4000,
      answers: [
        { question, answer: '', typed: 'Osl', correct: false, askedAt: at, answeredAt: at + 1000 },
        { question, answer: 'NOR', correct: true, askedAt: at + 1000, answeredAt: at + 3000 },
      ],
    });
    const [url, request] = fetchMock.mock.lastCall!;
    expect([url, request?.method]).toEqual(['/api/voyage/round', 'POST']);
    expect(JSON.parse(request?.body as string)).toEqual({
      date: '2027-01-07',
      startedAt: '2027-01-07T12:00:00.000Z',
      finishedAt: '2027-01-07T12:00:04.000Z',
      answers: [
        {
          targetId: 'NOR',
          answer: null,
          typed: 'Osl',
          askedAt: '2027-01-07T12:00:00.000Z',
          answeredAt: '2027-01-07T12:00:01.000Z',
        },
        {
          targetId: 'NOR',
          answer: 'NOR',
          askedAt: '2027-01-07T12:00:01.000Z',
          answeredAt: '2027-01-07T12:00:03.000Z',
        },
      ],
    });
    expect(arrival?.answers).toEqual([
      { countryId: 'NOR', right: false },
      { countryId: 'BHS', right: true },
    ]);
    expect(arrival?.nextAt).toBe(Date.UTC(2027, 0, 7, 23));
    expect(arrival?.board[1]).toMatchObject({ username: 'You', guest: true, rank: 2 });
  });
});
