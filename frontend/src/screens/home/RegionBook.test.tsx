import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fixtureCountries } from '../../test/fixtures';
import { renderApp } from '../../test/renderApp';
import { TILE_SAMPLES } from './tileSamples';

const countIn = (region: string) => fixtureCountries.filter((c) => c.region === region).length;

describe('RegionBook (ADR 0024)', () => {
  it('opens at the chosen region: its name and how many countries it has', async () => {
    renderApp('/?region=europe');
    expect(screen.getByRole('radio', { name: 'Europe' })).toBeChecked();
    expect(
      screen.getByText('Europe', { selector: '.book-title .visually-hidden' }),
    ).toBeInTheDocument();
    expect(await screen.findByText(`${countIn('Europe')} countries`)).toBeInTheDocument();
  });

  it('opens at the whole world on a plain visit, its slip labelled "World"', async () => {
    renderApp('/');
    const world = screen.getByRole('radio', { name: 'Whole world' });
    expect(world).toBeChecked();
    expect(world.closest('label')).toHaveTextContent('World');
    expect(
      screen.getByText('Whole world', { selector: '.book-cartouche-name' }),
    ).toBeInTheDocument();
    expect(await screen.findByText(`${fixtureCountries.length} countries`)).toBeInTheDocument();
  });

  it('letters the spread with the regions of a link with several, and counts their countries', async () => {
    renderApp('/?region=africa&region=europe');
    expect(screen.getByRole('radio', { name: 'Whole world' })).not.toBeChecked();
    expect(
      screen.getByText('Africa, Europe', { selector: '.book-cartouche-name' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(`${countIn('Africa') + countIn('Europe')} countries`),
    ).toBeInTheDocument();
  });

  it('turns the page to the region a slip is picked for: forwards to a later slip, back to an earlier one', async () => {
    const user = userEvent.setup();
    renderApp('/?region=europe');
    expect(document.querySelector('.book-leaf')).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Oceania' }));
    expect(
      screen.getByText('Oceania', { selector: '.book-title .visually-hidden' }),
    ).toBeInTheDocument();
    expect(screen.getByText(`${countIn('Oceania')} countries`)).toBeInTheDocument();
    expect(document.querySelector('.book-leaf')).toBeInTheDocument();
    expect(document.querySelector('.book-leaf--back')).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Africa' }));
    expect(document.querySelector('.book-leaf--back')).toBeInTheDocument();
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
