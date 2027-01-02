import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import LoginNote from './LoginNote';

afterEach(() => vi.useRealTimers());

it('goes once the day is over', () => {
  vi.useFakeTimers();
  render(<LoginNote until={Date.now() + 60_000} />, { wrapper: MemoryRouter });
  expect(screen.getByText('Log in today to keep your stamp and streak')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(60_000));
  expect(screen.queryByText('Log in today to keep your stamp and streak')).not.toBeInTheDocument();
});
