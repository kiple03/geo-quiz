import { askPlaceOnce } from './askPlaceOnce';

describe('askPlaceOnce', () => {
  it('asks once for the same results, and anew for others', async () => {
    const ask = vi.fn(() => Promise.resolve(4));
    expect(await askPlaceOnce('one', ask)).toBe(4);
    expect(await askPlaceOnce('one', ask)).toBe(4);
    expect(ask).toHaveBeenCalledOnce();
    await askPlaceOnce('two', ask);
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('asks again after a failure', async () => {
    const ask = vi.fn<() => Promise<number>>().mockRejectedValueOnce(new Error('Down'));
    await expect(askPlaceOnce('three', ask)).rejects.toThrow('Down');
    ask.mockResolvedValue(2);
    expect(await askPlaceOnce('three', ask)).toBe(2);
  });
});
