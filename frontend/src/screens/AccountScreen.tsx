import { useEffect, useId, useRef, useState, type ComponentProps, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { AccountForm, type FormField } from '../auth/AccountForm';
import '../auth/auth.css';
import { useAuth } from '../auth/authContext';
import { fieldMessage, formErrorsFrom, type FormErrors } from '../auth/formErrors';
import { authLinkState } from '../auth/returnTo';
import { emailProblem, newPasswordProblem, passwordHint } from '../auth/rules';
import type { AccountDetails } from '../data/account';
import { useAccountApi } from '../data/accountContext';
import { ApiError } from '../data/api';
import { clearPendingRound } from '../game/pendingRound';
import { Island } from '../ui/Island';
import { ACCOUNT_DELETED } from './accountDeleted';
import './AccountScreen.css';

/**
 * The logged-in player's account: their email address and password (ADR 0017), and
 * deleting the account (ADR 0016). Logged out, it offers to log in and comes back here
 * afterwards.
 */
function AccountScreen() {
  const { state, sessionExpired } = useAuth();
  const location = useLocation();
  // Set here, not in the form: once deleted, the player is logged out and the form is
  // gone, but this screen still sends them to the menu.
  const [deleted, setDeleted] = useState(false);
  // The session ended while deleting: the form is gone, so focus goes to the login
  // prompt that replaces it, which screen readers then read.
  const [sessionEnded, setSessionEnded] = useState(false);
  const loginPrompt = useRef<HTMLParagraphElement>(null);
  // A new password cancels an address waiting for confirmation: the email section reloads.
  const [passwordChanges, setPasswordChanges] = useState(0);
  const anonymous = state.status === 'anonymous';
  useEffect(() => {
    if (sessionEnded && anonymous) loginPrompt.current?.focus();
  }, [sessionEnded, anonymous]);

  if (deleted) return <Navigate to="/" replace state={ACCOUNT_DELETED} />;

  const endSession = () => {
    setSessionEnded(true);
    sessionExpired();
  };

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
        {/* The name with the player's island, their mark. */}
        <p className="account-player">
          <Island name={state.user.username} className="account-island" />
          <span className="visually-hidden">You are logged in as </span>
          <strong className="account-player-name">{state.user.username}</strong>
        </p>
        <EmailSection onSessionEnded={endSession} reloadKey={passwordChanges} />
        <PasswordSection
          onSessionEnded={endSession}
          onChanged={() => setPasswordChanges((n) => n + 1)}
        />
        <DeleteAccountForm
          username={state.user.username}
          onDeleted={() => setDeleted(true)}
          onSessionEnded={() => setSessionEnded(true)}
        />
      </>
    );
  }
  return (
    <section className="auth-screen account-screen">
      <h1>Account</h1>
      {content}
    </section>
  );
}

interface SectionProps {
  /** A call answered 401: the session ended on the server. */
  onSessionEnded: () => void;
}

type EmailField = 'email' | 'password';

const PASSWORD_AGAIN: FormField<'password'> = {
  name: 'password',
  label: 'Your password',
  errorLabel: 'Password',
  input: { name: 'current-password', type: 'password', autoComplete: 'current-password' },
};

/**
 * The account's email address (ADR 0017): the confirmed one, one waiting for its link,
 * and forms to send a link to a new address and to remove the address (or cancel the
 * waiting one). Both ask for the password: whoever controls the address can reset the
 * password.
 */
function EmailSection({
  onSessionEnded,
  reloadKey,
}: SectionProps & {
  /** Changed: load the details again (e.g. a new password cancelled a waiting address). */
  reloadKey: number;
}) {
  const api = useAccountApi();
  const id = useId();
  const [details, setDetails] = useState<AccountDetails | null>(null);
  // The details shown, for comparing with a reload's.
  const shown = useRef<AccountDetails | null>(null);
  useEffect(() => {
    shown.current = details;
  });
  // Announced by the live region below, which also shows the waiting address.
  const [cancelledByPassword, setCancelledByPassword] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Shown, and focused, after a removal: the form that had focus is gone.
  const [removedNote, setRemovedNote] = useState<string | null>(null);
  const removedRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (removedNote) removedRef.current?.focus();
  }, [removedNote]);

  // Bumped by "Try again": the details load again.
  const [attempt, setAttempt] = useState(0);
  // `onSessionEnded` is a new function on every render; read the latest from a ref.
  const sessionEnded = useRef(onSessionEnded);
  useEffect(() => {
    sessionEnded.current = onSessionEnded;
  });
  useEffect(() => {
    let current = true;
    api.getAccount().then(
      (loaded) => {
        if (!current) return;
        if (shown.current?.pendingEmail && !loaded.pendingEmail) setCancelledByPassword(true);
        setDetails(loaded);
      },
      (error: unknown) => {
        if (!current) return;
        if (error instanceof ApiError && error.status === 401) sessionEnded.current();
        else setLoadError(formErrorsFrom(error).form ?? 'Something went wrong.');
      },
    );
    return () => {
      current = false;
    };
  }, [api, attempt, reloadKey]);

  function retry() {
    setLoadError(null);
    setAttempt((n) => n + 1);
  }

  const fields: readonly FormField<EmailField>[] = [
    {
      name: 'email',
      label: details?.email ? 'New email address' : 'Email address',
      errorLabel: 'Email address',
      input: { name: 'email', type: 'email', autoComplete: 'email', autoCapitalize: 'none' },
    },
    PASSWORD_AGAIN,
  ];

  let content;
  if (loadError) {
    content = (
      <>
        <p className="form-error">{loadError}</p>
        <button type="button" className="button" onClick={retry}>
          Try again
        </button>
      </>
    );
  } else if (!details) {
    content = <p>Loading…</p>;
  } else {
    content = (
      <>
        {details.email ? (
          <p>
            Your email address is <strong>{details.email}</strong>. Password reset links go there.
          </p>
        ) : (
          <p>You have no email address. Without one, a forgotten password can’t be reset.</p>
        )}
        <div aria-live="polite">
          {details.pendingEmail && (
            <p>
              We sent a confirmation link to <strong>{details.pendingEmail}</strong>. Open it within
              24 hours to use that address.
            </p>
          )}
          {cancelledByPassword && !details.pendingEmail && (
            <p>
              Your new password cancelled the address that was waiting for confirmation. Its link no
              longer works; add the address again to get a new one.
            </p>
          )}
        </div>
        {removedNote && (
          <p ref={removedRef} tabIndex={-1} className="auth-note">
            {removedNote}
          </p>
        )}
        <AccountForm
          fields={fields}
          submitLabel="Send confirmation link"
          pendingLabel="Sending…"
          pendingNote="Sending the link…"
          validate={({ email, password }) => {
            const errors: Partial<Record<EmailField, string>> = {};
            const problem = emailProblem(email.trim());
            if (problem) errors.email = problem;
            if (!password) errors.password = 'is required';
            return errors;
          }}
          submit={({ email, password }) => api.setEmail(email.trim(), password)}
          onDone={({ email }) => {
            setRemovedNote(null);
            setCancelledByPassword(false);
            setDetails((current) => current && { ...current, pendingEmail: email.trim() });
          }}
          onSessionEnded={onSessionEnded}
        />
        {(details.email || details.pendingEmail) && (
          // Behind a disclosure, so removing isn't the first thing the section offers.
          <details className="account-more">
            {/* With only a waiting address, the same call cancels it. */}
            <summary>
              {details.email ? 'Remove email address' : 'Cancel the waiting address'}
            </summary>
            <AccountForm
              fields={[PASSWORD_AGAIN]}
              submitLabel={details.email ? 'Remove email address' : 'Cancel the waiting address'}
              pendingLabel={details.email ? 'Removing…' : 'Cancelling…'}
              pendingNote={
                details.email ? 'Removing your email address…' : 'Cancelling the waiting address…'
              }
              danger
              validate={({ password }) => (password ? {} : { password: 'is required' })}
              submit={({ password }) => api.removeEmail(password)}
              onDone={() => {
                setRemovedNote(
                  details.email
                    ? 'Your email address was removed.'
                    : 'The waiting address was cancelled. Its link no longer works.',
                );
                setDetails((current) => current && { ...current, email: null, pendingEmail: null });
              }}
              onSessionEnded={onSessionEnded}
            />
          </details>
        )}
      </>
    );
  }
  return (
    <section className="account-section" aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>Email address</h2>
      {content}
    </section>
  );
}

type PasswordField = 'currentPassword' | 'newPassword';

const PASSWORD_FIELDS: readonly FormField<PasswordField>[] = [
  {
    name: 'currentPassword',
    label: 'Current password',
    input: { name: 'current-password', type: 'password', autoComplete: 'current-password' },
  },
  {
    name: 'newPassword',
    label: 'New password',
    hint: passwordHint,
    passwordScale: true,
    input: { name: 'new-password', type: 'password', autoComplete: 'new-password' },
  },
];

/** Changing the password (ADR 0017): every other device is logged out, this one isn't. */
function PasswordSection({
  onSessionEnded,
  onChanged,
}: SectionProps & {
  /** After a change. */
  onChanged: () => void;
}) {
  const id = useId();
  const api = useAccountApi();
  const [changed, setChanged] = useState(false);
  return (
    <section className="account-section" aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>Password</h2>
      <p>Changing your password logs you out on every other device.</p>
      <AccountForm
        fields={PASSWORD_FIELDS}
        submitLabel="Change password"
        pendingLabel="Changing…"
        pendingNote="Changing your password…"
        validate={({ currentPassword, newPassword }) => {
          const errors: Partial<Record<PasswordField, string>> = {};
          if (!currentPassword) errors.currentPassword = 'is required';
          const problem = newPasswordProblem(newPassword);
          if (problem) errors.newPassword = problem;
          return errors;
        }}
        submit={({ currentPassword, newPassword }) => {
          setChanged(false);
          return api.changePassword(currentPassword, newPassword);
        }}
        onDone={() => {
          setChanged(true);
          onChanged();
        }}
        onSessionEnded={onSessionEnded}
      />
      <p aria-live="polite">
        {changed ? 'Your password was changed. Other devices were logged out.' : ''}
      </p>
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
    <section className="account-section account-section--danger" aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>Delete account</h2>
      <div className="account-danger-box">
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
      </div>
    </section>
  );
}

const FIELDS: readonly DeleteField[] = ['password', 'confirm'];

type InputProps = ComponentProps<'input'>;

export default AccountScreen;
