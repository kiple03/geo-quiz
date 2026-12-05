import { useEffect, useId, useRef, useState, type ComponentProps, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import '../auth/auth.css';
import { useAuth } from '../auth/authContext';
import { fieldMessage, formErrorsFrom, type FormErrors } from '../auth/formErrors';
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
  // The session ended while deleting: the form is gone, so focus goes to the login
  // prompt that replaces it, which screen readers then read.
  const [sessionEnded, setSessionEnded] = useState(false);
  const loginPrompt = useRef<HTMLParagraphElement>(null);
  const anonymous = state.status === 'anonymous';
  useEffect(() => {
    if (sessionEnded && anonymous) loginPrompt.current?.focus();
  }, [sessionEnded, anonymous]);

  if (deleted) return <Navigate to="/" replace state={ACCOUNT_DELETED} />;

  let content;
  if (state.status === 'loading') {
    content = <p>Loading…</p>;
  } else if (state.status === 'unavailable') {
    content = <p>Can’t reach the server right now, so your account can’t be shown.</p>;
  } else if (state.status === 'anonymous') {
    content = (
      <p ref={loginPrompt} tabIndex={-1}>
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
        <DeleteAccountForm
          username={state.user.username}
          onDeleted={() => setDeleted(true)}
          onSessionEnded={() => setSessionEnded(true)}
        />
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

type DeleteField = 'password' | 'confirm';

interface DeleteErrors {
  fields: Partial<Record<DeleteField, string>>;
  form?: string;
}

const NO_DELETE_ERRORS: DeleteErrors = { fields: {} };

interface DeleteAccountFormProps {
  username: string;
  onDeleted: () => void;
  onSessionEnded: () => void;
}

/**
 * Says what goes, then asks for the password and for the username typed again. Typing is
 * the confirmation, so there is no second "Are you sure?": a password manager may fill in
 * the password, but never the username after it, so deleting always takes typing. Errors
 * work like `CredentialsForm`'s: a field error is linked to its input and the first is
 * focused; any other error is focused above the form.
 */
function DeleteAccountForm({ username, onDeleted, onSessionEnded }: DeleteAccountFormProps) {
  const { deleteAccount, sessionExpired } = useAuth();
  const id = useId();
  const [values, setValues] = useState<Record<DeleteField, string>>({
    password: '',
    confirm: '',
  });
  const [errors, setErrors] = useState<DeleteErrors>(NO_DELETE_ERRORS);
  const [pending, setPending] = useState(false);
  // Bumped after each failed attempt, so focus moves even if the errors are the same.
  const [attempt, setAttempt] = useState(0);
  const inputs = useRef<Partial<Record<DeleteField, HTMLInputElement | null>>>({});
  const formError = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (attempt === 0) return;
    const first = FIELDS.find((field) => errors.fields[field]);
    if (first) inputs.current[first]?.focus();
    else formError.current?.focus();
  }, [attempt, errors]);

  function fail(next: DeleteErrors) {
    setErrors(next);
    setAttempt((n) => n + 1);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const invalid: DeleteErrors['fields'] = {};
    if (values.password === '') invalid.password = 'Password is required.';
    // Usernames ignore case, as when logging in.
    const typed = values.confirm.trim();
    if (typed === '') invalid.confirm = 'Type your username to confirm.';
    else if (typed.toLowerCase() !== username.toLowerCase()) {
      invalid.confirm = 'That is not your username.';
    }
    if (Object.keys(invalid).length > 0) return fail({ fields: invalid });

    setPending(true);
    setErrors(NO_DELETE_ERRORS);
    try {
      await deleteAccount(values.password);
    } catch (error) {
      setPending(false);
      // The session ended on the server: show the player as logged out (and the login
      // prompt here), not an error that trying again can't fix.
      if (error instanceof ApiError && error.status === 401) {
        onSessionEnded();
        return sessionExpired();
      }
      const found: FormErrors = formErrorsFrom(error);
      const password = found.fields.password;
      return fail(
        password
          ? { fields: { password: fieldMessage('Password', password) } }
          : { fields: {}, form: found.form },
      );
    }
    // A round kept for this player to save after logging in can't be saved any more.
    clearPendingRound();
    onDeleted();
  }

  const field = (name: DeleteField, label: string, input: Partial<InputProps>) => {
    const inputId = `${id}-${name}`;
    const error = errors.fields[name];
    return (
      <div className="field">
        <label htmlFor={inputId}>{label}</label>
        <input
          ref={(element) => {
            inputs.current[name] = element;
          }}
          id={inputId}
          spellCheck={false}
          value={values[name]}
          onChange={(event) => setValues((v) => ({ ...v, [name]: event.target.value }))}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : undefined}
          {...input}
        />
        {error && (
          <p id={`${inputId}-error`} className="field-error">
            {error}
          </p>
        )}
      </div>
    );
  };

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
        {field('password', 'Your password', {
          name: 'password',
          type: 'password',
          autoComplete: 'current-password',
        })}
        {/* After the password, and not named like a username field, so password
            managers don't fill it in. */}
        {field('confirm', 'Type your username to confirm', {
          name: 'confirm-delete',
          type: 'text',
          autoComplete: 'off',
          autoCapitalize: 'none',
        })}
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

const FIELDS: readonly DeleteField[] = ['password', 'confirm'];

type InputProps = ComponentProps<'input'>;

export default AccountScreen;
