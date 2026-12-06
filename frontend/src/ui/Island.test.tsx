import { act, render } from '@testing-library/react';
import type { Contours } from './loadContours';

/**
 * Island and IslandMark load d3-contour once for every island on the page. Each test
 * imports a fresh copy of the module, so none starts with d3-contour already loaded.
 */
async function freshIsland(load: () => Promise<Contours>) {
  vi.resetModules();
  vi.doMock('./loadContours', () => ({ loadContours: load }));
  return import('./Island');
}

const realContours = async () => (await import('d3-contour')).contours;

afterEach(() => {
  vi.doUnmock('./loadContours');
  vi.useRealTimers();
});

describe('Island', () => {
  it('shows open sea for an empty name, then the island once a name is typed', async () => {
    const { Island } = await freshIsland(realContours);
    const { container, rerender } = render(<Island name="" />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('.island-open-sea')).not.toBeNull();

    rerender(<Island name="ann" />);

    await vi.waitFor(() => expect(container.querySelector('.island-coast')).not.toBeNull());
  });

  it('draws once d3-contour has loaded for another island first', async () => {
    const { Island, IslandMark } = await freshIsland(realContours);
    // The island has no name yet, so it doesn't load; the mark loads d3-contour.
    const { container, rerender } = render(
      <>
        <Island name="" />
        <IslandMark name="bo" />
      </>,
    );
    await vi.waitFor(() => expect(container.querySelector('.island-mark path')).not.toBeNull());

    rerender(
      <>
        <Island name="ann" />
        <IslandMark name="bo" />
      </>,
    );

    await vi.waitFor(() => expect(container.querySelector('.island-coast')).not.toBeNull());
  });

  it('tries the chunk again later when it fails, with the same name', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const contours = await realContours();
    const load = vi
      .fn<() => Promise<Contours>>()
      .mockRejectedValueOnce(new Error('chunk failed'))
      .mockResolvedValue(contours);
    const { IslandMark } = await freshIsland(load);
    const { container } = render(<IslandMark name="ann" />);
    await act(async () => {});
    expect(load).toHaveBeenCalledOnce();
    expect(container.querySelector('.island-mark path')).toBeNull();
    // Its room stays, so nothing moves when it comes.
    expect(container.querySelector('.island-mark')).not.toBeNull();

    await act(async () => {
      await vi.runOnlyPendingTimersAsync();
    });

    expect(load).toHaveBeenCalledTimes(2);
    expect(container.querySelector('.island-mark path')).not.toBeNull();
  });
});
