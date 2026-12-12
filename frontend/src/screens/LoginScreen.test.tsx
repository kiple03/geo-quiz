import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../data/api';
import { renderApp } from '../test/renderApp';

const apiError = (status: number, detail: string, fieldErrors?: Record<string, string>) =>
  new ApiError(detail, { status, reachedApi: true, fieldErrors });

const account = () => screen.getByRole('navigation', { name: 'Account' });

async function fillIn(username: string, password: string) {
  const user = userEvent.setup();
  if (username) await user.type(screen.getByLabelText('Username'), username);
  if (password) await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Log in' }));
  return user;
}

describe('LoginScreen', () => {
  it('has labelled inputs that password managers recognise', () => {
    renderApp('/login');
    expect(screen.getByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByLabelText('Username')).toHaveAttribute('autocomplete', 'username');
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'current-password');
  });

  // Password managers fill both fields in one go, with no render between the two.
  it('keeps both fields when they are filled in one task', async () => {
    const login = vi.fn(() => Promise.resolve({ username: 'Ann' }));
    renderApp('/login', { auth: { login } });
    const fill = (input: HTMLElement, value: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };

    fill(screen.getByLabelText('Username'), 'ann');
    fill(screen.getByLabelText('Password'), 'secret12');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Log in' }));

    expect(login).toHaveBeenCalledWith({ username: 'ann', password: 'secret12' });
  });

  it('logs in and goes back to the page the player came from', async () => {
    const login = vi.fn(() => Promise.resolve({ username: 'Ann' }));
    const user = userEvent.setup();
    renderApp('/?region=asia', { auth: { login } });

    await user.click(
      await within(await screen.findByRole('navigation', { name: 'Account' })).findByText('Log in'),
    );
    await fillIn(' ann ', 'secret 12');

    expect(login).toHaveBeenCalledWith({ username: 'ann', password: 'secret 12' });
    expect(await screen.findByRole('radio', { name: 'Asia' })).toBeChecked();
    expect(
      within(account()).getByRole('button', { name: 'Ann, account menu' }),
    ).toBeInTheDocument();
  });

  it('goes to the menu after logging in when opened directly', async () => {
    renderApp('/login');
    await fillIn('ann', 'secret12');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Paper Globe' }),
    ).toBeInTheDocument();
  });

  it('checks for empty fields before sending, and focuses the first', async () => {
    const login = vi.fn();
    renderApp('/login');
    await fillIn('', 'secret12');

    const username = screen.getByLabelText('Username');
    expect(username).toHaveFocus();
    expect(username).toHaveAttribute('aria-invalid', 'true');
    expect(username).toHaveAccessibleDescription('Username is required.');
    expect(login).not.toHaveBeenCalled();
  });

  it('shows a wrong password above the form and moves focus there', async () => {
    renderApp('/login', {
      auth: { login: () => Promise.reject(apiError(401, 'Wrong username or password.')) },
    });
    await fillIn('ann', 'wrong-pass');

    const error = await screen.findByText('Wrong username or password.');
    expect(error).toHaveFocus();
    expect(screen.getByLabelText('Password')).toHaveValue('wrong-pass');
    expect(within(account()).getByRole('link', { name: 'Log in' })).toBeInTheDocument();
  });

  it('turns the compass needle when a login is turned down', async () => {
    renderApp('/login', {
      auth: { login: () => Promise.reject(apiError(401, 'Wrong username or password.')) },
    });
    const compass = document.querySelector('.compass');
    expect(compass).toHaveAttribute('aria-hidden', 'true');
    const needle = document.querySelector<SVGGElement>('.compass-needle');
    expect(needle?.style.transform).toBe('');

    await fillIn('ann', 'wrong-pass');
    await screen.findByText('Wrong username or password.');
    // Animations are off in jsdom: the needle points where the spin ends.
    expect(needle?.style.transform).toBe('rotate(162deg)');

    await userEvent.setup().click(screen.getByRole('button', { name: 'Log in' }));
    await vi.waitFor(() => expect(needle?.style.transform).toBe('rotate(362deg)'));
  });

  it('leaves the compass alone when the form is only incomplete', async () => {
    renderApp('/login');
    await fillIn('ann', '');
    expect(screen.getByLabelText('Password')).toHaveFocus();
    expect(document.querySelector<SVGGElement>('.compass-needle')?.style.transform).toBe('');
  });

  it.each([
    [
      'the database is down (503)',
      apiError(503, 'The server is not available right now. Try again later.'),
      'The server is not available right now. Try again later.',
    ],
    [
      'too many attempts were made (429)',
      apiError(429, 'Too many requests. Wait 3 minutes, then try again.'),
      'Too many requests. Wait 3 minutes, then try again.',
    ],
    [
      'the server has a bug (500)',
      apiError(500, 'Something went wrong on the server.'),
      'Something went wrong on the server.',
    ],
    [
      'the API is unreachable',
      new ApiError("Can't reach the server right now. Try again later.", {
        status: 0,
        reachedApi: false,
      }),
      "Can't reach the server right now. Try again later.",
    ],
  ])('never reports a wrong password when %s', async (_, error, message) => {
    renderApp('/login', { auth: { login: () => Promise.reject(error) } });
    await fillIn('ann', 'secret12');
    expect(await screen.findByText(message)).toHaveFocus();
    expect(screen.queryByText(/wrong username or password/i)).not.toBeInTheDocument();
  });

  it('says it is busy while the request runs, keeping focus on the button', async () => {
    const login = vi.fn(() => new Promise<never>(() => {}));
    renderApp('/login', { auth: { login } });
    const user = await fillIn('ann', 'secret12');

    const button = screen.getByRole('button', { name: 'Logging in…' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('Logging in…');
    await user.click(button);
    expect(login).toHaveBeenCalledOnce();
  });

  it('shows a note instead of the form when already logged in', async () => {
    renderApp('/login', { auth: { getSession: () => Promise.resolve({ username: 'Ann' }) } });
    expect(await screen.findByText(/you are logged in as/i)).toHaveTextContent('Ann');
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
  });

  it('treats /Login/ as the login screen, not as a page to go back to', async () => {
    const user = userEvent.setup();
    renderApp('/Login/');
    await user.click(
      await within(screen.getByRole('main')).findByRole('link', { name: 'Register' }),
    );
    await user.type(screen.getByLabelText('Username'), 'ann');
    await user.type(screen.getByLabelText('Password'), 'secret12');
    await user.click(screen.getByRole('button', { name: 'Register' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Paper Globe' }),
    ).toBeInTheDocument();
  });

  it('passes the page to go back to on to the register screen', async () => {
    const user = userEvent.setup();
    renderApp('/?region=asia');
    await user.click(
      await within(await screen.findByRole('navigation', { name: 'Account' })).findByText('Log in'),
    );
    await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'Register' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Register' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Username'), 'ann');
    await user.type(screen.getByLabelText('Password'), 'secret12');
    await user.click(screen.getByRole('button', { name: 'Register' }));
    expect(await screen.findByRole('radio', { name: 'Asia' })).toBeChecked();
  });
});
