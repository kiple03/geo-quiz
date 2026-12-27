type Faked = NonNullable<Parameters<typeof vi.useFakeTimers>[0]>['toFake'];

/**
 * Gives every test in this file (or `describe`) a clock that moves only when the test or Testing
 * Library moves it, so nothing waits in real time and a busy machine can't fire a timer mid-test
 * (issue #13: with `shouldAdvanceTime` the clock also follows real time). Testing Library moves
 * fake timers itself in `findBy*`, `waitFor` and after each event, but only when it sees Jest's:
 * the stub lets it see Vitest's. For events, use
 * `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`, not the bare `userEvent`.
 *
 * Waiting this way takes no real time, so something really loaded (`import()`) may come too
 * late: import it in the test file too.
 */
export function fakeClock(toFake?: Faked) {
  beforeEach(() => {
    vi.useFakeTimers(toFake && { toFake });
    vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    // A test that ran out of time may still be waiting for something. Its wait ends when it
    // sees real timers; with the next test's clock it would go on for ever, and the run with it.
    await new Promise((resolve) => setTimeout(resolve));
  });
}
