import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import '../auth/auth.css';
import { useAuth } from '../auth/authContext';
import { fieldMessage, formErrorsFrom, NO_ERRORS, type FormErrors } from '../auth/formErrors';
import { authLinkState } from '../auth/returnTo';
import { ApiError } from '../data/api';
import { clearPendingRound } from '../game/pendingRound';
import { ACCOUNT_DELETED } from './accountDeleted';
import './AccountScreen.css';

/**
 * The logged-in player's account (ADR 0016): who they are, and deleting the account.
 * Logged out, it offers to log in and comes back here afterwards.
 */
function AccountScreen() {
  const { state } = useAuth();
  const location = useLocation();
  // Set here, not in the form: once deleted, the player is logged out and the form is
  // gone, but this screen still sends them to the menu.
  const [deleted, setDeleted] = useState(false);

  if (deleted) return <Navigate to="/" replace state={ACCOUNT_DELETED} />;

  let content;
  if (state.status === 'loading') {
    content = <p>Loading…</p>;
  } else if (state.status === 'unavailable') {
    content = <p>Can’t reach the server right now, so your account can’t be shown.</p>;
  } else if (state.status === 'anonymous') {
    content = (
      <p>
        <Link to="/login" state={authLinkState(location)}>
          Log in
        </Link>{' '}
        to see your account.
      </p>
    );
  } else {
    content = (
      <>
        <p>
          You are logged in as <strong>{state.user.username}</strong>.
        </p>
        <DeleteAccountForm onDeleted={() => setDeleted(true)} />
      </>
    );
  }
  return (
    <section className="auth-screen">
      <h1>Account</h1>
      {content}
    </section>
  );
}

/**
 * Says what goes, then asks for the password: typing it is the confirmation, so there is
 * no second "Are you sure?". Errors work like `CredentialsForm`'s: a field error is
 * linked to the input and focused, any other error is focused above the form.
 */
function DeleteAccountForm({ onDeleted }: { onDeleted: () => void }) {
  const { deleteAccount, sessionExpired } = useAuth();
  const id = useId();
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FormErrors>(NO_ERRORS);
  const [pending, setPending] = useState(false);
  // Bumped after each failed attempt, so focus moves even if the errors are the same.
  const [attempt, setAttempt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const formError = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (attempt === 0) return;
    if (errors.fields.password) input.current?.focus();
    else formError.current?.focus();
  }, [attempt, errors]);

  function fail(next: FormErrors) {
    setErrors(next);
    setAttempt((n) => n + 1);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (password === '') return fail({ fields: { password: 'is required' } });

    setPending(true);
    setErrors(NO_ERRORS);
    try {
      await deleteAccount(password);
    } catch (error) {
      setPending(false);
      // The session ended on the server: show the player as logged out (and the login
      // prompt here), not an error that trying again can't fix.
      if (error instanceof ApiError && error.status === 401) return sessionExpired();
      return fail(formErrorsFrom(error));
    }
    // A round kept for this player to save after logging in can't be saved any more.
    clearPendingRound();
    onDeleted();
  }

  const inputId = `${id}-password`;
  const error = errors.fields.password;
  return (
    <section className="account-section" aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>Delete account</h2>
      <p>
        This deletes your account, every round you saved and your places on the leaderboards. It
        can’t be undone, and others can then register your username.
      </p>
      <form className="credentials-form" noValidate onSubmit={handleSubmit}>
        {errors.form && (
          <p ref={formError} className="form-error" tabIndex={-1}>
            {errors.form}
          </p>
        )}
        <div className="field">
          <label htmlFor={inputId}>Your password</label>
          <input
            ref={input}
            id={inputId}
            name="password"
            type="password"
            autoComplete="current-password"
            spellCheck={false}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${inputId}-error` : undefined}
          />
          {error && (
            <p id={`${inputId}-error`} className="field-error">
              {fieldMessage('Password', error)}
            </p>
          )}
        </div>
        <div>
          {/* Stays focusable while pending; aria-disabled and the note below say that
              it is busy. */}
          <button
            type="submit"
            className="button button--danger"
            aria-disabled={pending ? true : undefined}
          >
            {pending ? 'Deleting…' : 'Delete my account'}
          </button>
        </div>
        {/* Not role="status": the game screens use that for their answer feedback. */}
        <p aria-live="polite" className="visually-hidden">
          {pending ? 'Deleting your account…' : ''}
        </p>
      </form>
    </section>
  );
}

export default AccountScreen;
