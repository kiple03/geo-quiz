import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import countriesRaw from '../../../public/data/countries.json?raw';
import worldRaw from '../../../public/data/world.topo.json?raw';
import { parseCountries, parseWorld } from '../../data/validate';
import OverlandMap from './OverlandMap';

const world = parseWorld(JSON.parse(worldRaw));
const countries = new Map(
  parseCountries(JSON.parse(countriesRaw)).map((country) => [country.id, country]),
);
const capitalOf = (id: string) => countries.get(id)?.capitalPositions[0];
const nameOf = (id: string) => countries.get(id)?.name ?? id;

/** The results of Spain to Greece by these countries, with one of them picked. */
const results = (by: string, picked?: string) => {
  const route = ['ESP', ...by.split(' '), 'GRC'];
  return (
    <OverlandMap
      world={world}
      ends={['ESP', 'GRC']}
      looks={new Map(route.map((id) => [id, 'route']))}
      lines={[]}
      capitalOf={capitalOf}
      nameOf={nameOf}
      picked={picked === undefined ? undefined : { id: picked, key: 0 }}
      frame={route}
      onPick={() => undefined}
      label="Perfect routes"
    />
  );
};

const transform = (container: HTMLElement) =>
  container.querySelector('[data-copy="0"]')!.parentElement!.getAttribute('transform')!;
const zoomOf = (container: HTMLElement) =>
  Number(/scale\(([\d.]+)\)/.exec(transform(container))![1]);

describe('the map of Overland', () => {
  it('keeps the player’s zoom when another country is chosen in the results', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(results('FRA CHE AUT HUN SRB BGR', 'SRB'));
    const home = zoomOf(container);
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    const close = transform(container);
    const zoom = zoomOf(container);
    expect(zoomOf(container)).toBeGreaterThan(home);

    // In view already: nothing moves.
    rerender(results('FRA CHE AUT HUN SRB MKD', 'AUT'));
    expect(transform(container)).toBe(close);

    // Far off: the map moves there, no further out.
    rerender(results('FRA DEU POL RUS AZE TUR', 'AZE'));
    expect(transform(container)).not.toBe(close);
    expect(zoomOf(container)).toBeCloseTo(zoom, 5);
    expect(zoomOf(container)).toBeGreaterThan(home);

    // Only the button goes out, to the route on the map now.
    await user.click(screen.getByRole('button', { name: /whole|reset|all/i }));
    expect(zoomOf(container)).toBeLessThan(home);
  });

  it('shows where a second wrong country is, named while the map still shows the first', async () => {
    // With animations.
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const travelling = (wrong?: { id: string; key: number }) => (
      <OverlandMap
        world={world}
        ends={['ESP', 'GRC']}
        looks={
          new Map([
            ['ESP', 'route'],
            ['GRC', 'route'],
          ])
        }
        lines={[]}
        capitalOf={capitalOf}
        nameOf={nameOf}
        wrong={wrong}
        label="The way"
      />
    );
    const { container, rerender } = render(travelling());
    const home = zoomOf(container);
    rerender(travelling({ id: 'BRA', key: 1 }));
    await waitFor(() => expect(zoomOf(container)).toBeLessThan(home / 2));
    const out = await settled(container);
    rerender(travelling({ id: 'ARG', key: 2 }));
    expect(await settled(container)).toBeLessThanOrEqual(out);
    vi.unstubAllGlobals();
  });
});

/** The zoom once the map has stopped moving. */
async function settled(container: HTMLElement): Promise<number> {
  await new Promise((resolve) => setTimeout(resolve, 500));
  return zoomOf(container);
}
