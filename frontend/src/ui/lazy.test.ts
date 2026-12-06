import { loadOnce } from './lazy';

describe('loadOnce', () => {
  it('loads once and keeps it', async () => {
    const load = vi.fn(() => Promise.resolve(42));
    const get = loadOnce(load);
    expect(await get()).toBe(42);
    expect(await get()).toBe(42);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('tries again after a failed load', async () => {
    const load = vi
      .fn<() => Promise<number>>()
      .mockRejectedValueOnce(new Error('chunk failed'))
      .mockResolvedValueOnce(7);
    const get = loadOnce(load);
    await expect(get()).rejects.toThrow('chunk failed');
    expect(await get()).toBe(7);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
