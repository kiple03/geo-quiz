import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fixtureCountries } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';
import { TILE_SAMPLES } from './tileSamples';

const countIn = (region: string) => fixtureCountries.filter((c) => c.region === region).length;
const globeName = () => document.querySelector('.book-globe-name')?.textContent;

describe('RegionBook (ADR 0028)', () => {
  it('opens at the chosen region: its key row checked, with its count, and its name on the globe', async () => {
    renderApp('/?region=europe');
    const europe = screen.getByRole('radio', { name: 'Europe' });
    expect(europe).toBeChecked();
    expect(screen.getByRole('group', { name: 'Region' })).toBeInTheDocument();
    expect(globeName()).toBe('EUROPE');
    await vi.waitFor(() =>
      expect(europe).toHaveAccessibleDescription(`${countIn('Europe')} country`),
    );
  });

  it('opens at the whole world on a plain visit', async () => {
    renderApp('/');
    const world = screen.getByRole('radio', { name: 'Whole world' });
    expect(world).toBeChecked();
    expect(globeName()).toBe('WHOLE WORLD');
    await vi.waitFor(() =>
      expect(world).toHaveAccessibleDescription(`${fixtureCountries.length} countries`),
    );
  });

  it('counts territories only when they are asked (ADR 0027)', async () => {
    const gammaland = { ...fixtureCountries[0], id: 'GGG', name: 'Gammaland', isCountry: false };
    renderApp('/?region=europe&territories=on', {
      loaders: { countries: () => Promise.resolve([...fixtureCountries, gammaland]) },
    });
    await vi.waitFor(() =>
      expect(screen.getByRole('radio', { name: 'Europe' })).toHaveAccessibleDescription(
        `${countIn('Europe') + 1} with territories`,
      ),
    );
  });

  it('checks no row for a link with several regions, and names them on the globe', () => {
    renderApp('/?region=africa&region=europe');
    expect(screen.getByRole('radio', { name: 'Whole world' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Europe' })).not.toBeChecked();
    expect(globeName()).toBe('AFRICA, EUROPE');
  });

  it('turns to the region a key row is picked for', async () => {
    const user = userEvent.setup();
    renderApp('/?region=europe');
    await user.click(screen.getByRole('radio', { name: 'Oceania' }));
    expect(screen.getByRole('radio', { name: 'Oceania' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Oceania' })).toHaveFocus();
    expect(globeName()).toBe('OCEANIA');
  });

  it("shows the region's flags on the Flags tile", async () => {
    const user = userEvent.setup();
    const { container } = renderApp('/?region=europe');
    const flags = () =>
      [...container.querySelectorAll('.tile-flags img')].map((img) =>
        img.getAttribute('src')?.replace(/^.*\/(\w+)\.svg$/, '$1'),
      );
    expect(flags()).toEqual(TILE_SAMPLES.europe.flags);
    await user.click(screen.getByRole('radio', { name: 'Oceania' }));
    expect(flags()).toEqual(TILE_SAMPLES.oceania.flags);
    await act(async () => {});
  });
});
