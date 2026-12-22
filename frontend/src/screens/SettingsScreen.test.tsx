import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/renderApp';

const group = (name: string) => screen.getByRole('group', { name });

describe('SettingsScreen (ADR 0026)', () => {
  it('is linked from the header for everyone, as a compass rose named "Settings"', async () => {
    const user = userEvent.setup();
    renderApp('/scores');
    const link = within(screen.getByRole('banner')).getByRole('link', { name: 'Settings' });
    expect(link).toHaveAttribute('href', '/settings');

    await user.click(link);
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    expect(
      within(screen.getByRole('banner')).getByRole('link', { name: 'Settings' }),
    ).toHaveAttribute('aria-current', 'page');
  });

  it('starts with day, the device’s animation setting and no speedrun', () => {
    renderApp('/settings');
    expect(within(group('Theme')).getByRole('radio', { name: 'Day' })).toBeChecked();
    expect(
      within(group('Animations')).getByRole('radio', { name: 'Like my device' }),
    ).toBeChecked();
    expect(within(group('Speedrun')).getByRole('radio', { name: 'Off' })).toBeChecked();
  });

  it('describes each choice in words, beside a sample hidden from screen readers', () => {
    renderApp('/settings');
    expect(group('Speedrun')).toHaveAccessibleDescription(
      /^After a right answer, the next question comes by itself after a second\./,
    );
    expect(group('Theme')).toHaveAccessibleDescription(/^Day is the atlas as printed/);
    const samples = document.querySelectorAll('.key-sample');
    expect(samples).toHaveLength(3);
    for (const sample of samples) expect(sample).toHaveAttribute('aria-hidden', 'true');
  });

  it('applies and keeps each choice as it is picked', async () => {
    const user = userEvent.setup();
    renderApp('/settings');

    await user.click(within(group('Theme')).getByRole('radio', { name: 'Night' }));
    expect(localStorage.getItem('geoquiz.theme')).toBe('night');
    expect(document.documentElement.dataset.theme).toBe('night');

    await user.click(within(group('Animations')).getByRole('radio', { name: 'On' }));
    expect(localStorage.getItem('geoquiz.motion')).toBe('on');
    expect(document.documentElement.dataset.motion).toBe('on');

    await user.click(within(group('Speedrun')).getByRole('radio', { name: 'On' }));
    expect(within(group('Speedrun')).getByRole('radio', { name: 'On' })).toBeChecked();
    expect(localStorage.getItem('geoquiz.speedrun')).toBe('on');

    // Back to the defaults: nothing stored (but that the intro was seen, by renderApp).
    await user.click(within(group('Theme')).getByRole('radio', { name: 'Day' }));
    await user.click(within(group('Animations')).getByRole('radio', { name: 'Like my device' }));
    await user.click(within(group('Speedrun')).getByRole('radio', { name: 'Off' }));
    expect(Object.keys(localStorage)).toEqual(['geoquiz.intro']);
  });

  it('shows a choice kept from an earlier visit', () => {
    localStorage.setItem('geoquiz.speedrun', 'on');
    localStorage.setItem('geoquiz.theme', 'device');
    renderApp('/settings');
    expect(within(group('Speedrun')).getByRole('radio', { name: 'On' })).toBeChecked();
    expect(within(group('Theme')).getByRole('radio', { name: 'Like my device' })).toBeChecked();
  });

  it('leaves the settings out of the footer, which credits the sources instead', () => {
    renderApp('/');
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).queryByRole('group')).not.toBeInTheDocument();
    expect(within(footer).getByRole('link', { name: 'Natural Earth' })).toHaveAttribute(
      'href',
      'https://www.naturalearthdata.com/',
    );
  });
});
