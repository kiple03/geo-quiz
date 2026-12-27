import { act, waitFor } from '@testing-library/react';

/**
 * An API call that waits until the test answers it, oldest first. `answer` and `fail` wait
 * until the page has asked: answering before that did nothing, which failed on a busy machine.
 */
export function heldCall<T>() {
  const waiting: { resolve: (value: T) => void; reject: (error: unknown) => void }[] = [];
  const call = vi.fn(
    () => new Promise<T>((resolve, reject) => void waiting.push({ resolve, reject })),
  );
  const asked = async () => {
    await waitFor(() => expect(waiting, 'calls waiting for an answer').not.toHaveLength(0));
    return waiting.shift()!;
  };
  return {
    call,
    answer: async (value: T) => {
      const { resolve } = await asked();
      await act(async () => resolve(value));
    },
    fail: async (error: unknown) => {
      const { reject } = await asked();
      await act(async () => reject(error));
    },
  };
}
