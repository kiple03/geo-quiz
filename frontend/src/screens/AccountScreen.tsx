import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { AccountForm, type FormField } from '../auth/AccountForm';
import '../auth/auth.css';
import BackLine from '../app/BackLine';
import { useAuth } from '../auth/authContext';
import { fieldMessage, formErrorsFrom, type FormErrors } from '../auth/formErrors';
import { authLinkState } from '../auth/returnTo';
import { emailProblem, newPasswordProblem, passwordHint } from '../auth/rules';
import type { AccountDetails } from '../data/account';
import { useAccountApi } from '../data/accountContext';
import { ApiError } from '../data/api';
import { dropKeptCities } from '../game/cities/keptCities';
import { journeySlot } from '../game/overland/keptJourney';
import { dropKeptLettersOwnedBy } from '../game/letters/keptLetters';
import { dropKeptFill } from '../game/fill/keptGame';
import { clearPendingRound } from '../game/pendingRound';
import { dropKeptVoyageOwnedBy } from '../game/voyage/keptVoyage';
import { dropShownResults } from '../game/shownResults';
import Glide from '../ui/Glide';
import { Island } from '../ui/Island';
import { ACCOUNT_DELETED } from './accountDeleted';
import { dateFormat } from './format';
import './AccountScreen.css';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';

/**
 * The logged-in player's account (ADR 0018, issue #75): their island and name, then the
 * account's key, a box with an entry for the email address and one for the password
 * (ADR 0017), and deleting the account (ADR 0016) in a restricted area below it. Each
 * entry says how things stand and opens its form with a button, one at a time. Logged
 * out, it offers to log in and comes back here afterwards.
 */
function AccountScreen() {
  const { state, sessionExpired } = useAuth();
  const location = useLocation();
  // Set here, not in the form: once deleted, the player is logged out and the form is
  // gone, but this screen still sends them to the menu.
  const [deleted, setDeleted] = useState(false);
  // The session ended: the forms are gone, so focus goes to the login prompt that
  // replaces them, which screen readers then read.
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
      <AccountSheet
        username={state.user.username}
        onDeleted={() => setDeleted(true)}
        onSessionEnded={() => {
          setSessionEnded(true);
          sessionExpired();
        }}
        onDeleteSessionEnded={() => setSessionEnded(true)}
      />
    );
  }
  return (
    <section className="auth-screen account-screen">
      <PageTitle title={pageTitle('Account')} />
      <BackLine />
      <h1>Account</h1>
      {content}
    </section>
  );
}

/** The entries that open a form; one is open at a time. */
type EntryId = 'email' | 'password' | 'delete';

interface AccountSheetProps {
  username: string;
  onDeleted: () => void;
  /** A call answered 401: the session ended on the server. */
  onSessionEnded: () => void;
  /** Deleting answered 401 (the form tells the auth state itself). */
  onDeleteSessionEnded: () => void;
}

function AccountSheet({
  username,
  onDeleted,
  onSessionEnded,
  onDeleteSessionEnded,
}: AccountSheetProps) {
  const api = useAccountApi();
  const [open, setOpen] = useState<EntryId | null>(null);
  // The entry whose form is waiting for the server. It stays open, and no other opens,
  // until the answer is in: an error would otherwise go with the form.
  const [sending, setSending] = useState<EntryId | null>(null);
  // The account's details (ADR 0017): the header's line and the email entry.
  const [details, setDetails] = useState<AccountDetails | null>(null);
  // The details shown, for comparing with a reload's.
  const shown = useRef<AccountDetails | null>(null);
  useEffect(() => {
    shown.current = details;
  });
  // A new password cancels an address waiting for confirmation: the details reload.
  const [passwordChanges, setPasswordChanges] = useState(0);
  // Announced in the email entry, which also shows the waiting address.
  const [cancelledByPassword, setCancelledByPassword] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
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
  }, [api, attempt, passwordChanges]);

  const entry = (id: EntryId) => ({
    open: open === id,
    busy: sending !== null,
    onToggle: () => {
      if (sending === null) setOpen((current) => (current === id ? null : id));
    },
    onSending: (pending: boolean) => setSending(pending ? id : null),
  });
  /** After a change: the entry's own form closes (not one opened since). */
  const close = (id: EntryId) => setOpen((current) => (current === id ? null : current));

  return (
    <>
      <div className="account-player">
        <Island name={username} className="account-island" />
        <p className="account-player-name">
          <span className="visually-hidden">You are logged in as </span>
          {username}
        </p>
        {details && (
          <p className="account-player-since note">
            On the map since {dateFormat.format(details.createdAt)} ·{' '}
            {details.roundsSaved === 1 ? '1 round' : `${details.roundsSaved} rounds`} saved
          </p>
        )}
      </div>
      <div className="account-key">
        <p className="account-key-caption" aria-hidden="true">
          Account
        </p>
        <EmailEntry
          {...entry('email')}
          details={details}
          setDetails={setDetails}
          loadError={loadError}
          retry={() => {
            setLoadError(null);
            setAttempt((n) => n + 1);
          }}
          cancelledByPassword={cancelledByPassword}
          clearCancelledByPassword={() => setCancelledByPassword(false)}
          onSent={() => close('email')}
          onRemoved={() => close('email')}
          onSessionEnded={onSessionEnded}
        />
        <PasswordEntry
          {...entry('password')}
          onChanged={() => {
            close('password');
            setPasswordChanges((n) => n + 1);
          }}
          onSessionEnded={onSessionEnded}
        />
      </div>
      <DeleteEntry
        {...entry('delete')}
        username={username}
        onDeleted={onDeleted}
        onSessionEnded={onDeleteSessionEnded}
      />
    </>
  );
}

/** Deleting the account (ADR 0016), in the restricted area. */
function DeleteEntry({
  username,
  onDeleted,
  onSessionEnded,
  onSending,
  ...entry
}: EntryProps & SendingProps & DeleteAccountFormProps) {
  return (
    <KeyEntry
      {...entry}
      className="account-restricted"
      caption="Restricted area"
      heading="Delete account"
      action="Delete account…"
      danger
      status={<p>Your account, every round you saved and your leaderboard places, for good.</p>}
    >
      <DeleteAccountForm
        username={username}
        onDeleted={onDeleted}
        onSessionEnded={onSessionEnded}
        onPendingChange={onSending}
      />
    </KeyEntry>
  );
}

interface EntryProps {
  open: boolean;
  /** A form is waiting for the server: the buttons don't open or close anything. */
  busy: boolean;
  onToggle: () => void;
}

interface SendingProps {
  /** The entry's form starts (true) or stops (false) waiting for the server. */
  onSending: (pending: boolean) => void;
}

/**
 * One entry of the account's key: a heading, how things stand (`status`) and a button
 * that opens the form (`children`) under them. Opening moves focus to the form's first
 * field; when the form closes after a change, focus goes back to the button.
 */
function KeyEntry({
  open,
  busy,
  onToggle,
  heading,
  status,
  action,
  danger = false,
  className = 'account-entry',
  caption,
  children,
}: EntryProps & {
  heading: string;
  status: ReactNode;
  /** The button's text; no button (and no form) while there is nothing to open. */
  action?: string;
  danger?: boolean;
  className?: string;
  /** Lettered into the box's top edge. */
  caption?: string;
  children: ReactNode;
}) {
  const id = useId();
  const formRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    // Every entry starts closed, so this runs only when the player opens one.
    if (open) formRef.current?.querySelector('input')?.focus();
    // Closed after a change, the form took the focus with it: back to the button. (Not
    // when another entry's button closed it: that button has the focus.)
    else if (wasOpen.current && document.activeElement === document.body) {
      toggleRef.current?.focus();
    }
    wasOpen.current = open;
  }, [open]);
  return (
    <section className={className} aria-labelledby={`${id}-heading`}>
      {caption && (
        <p className="account-restricted-caption" aria-hidden="true">
          {caption}
        </p>
      )}
      {/* The form opening, and what it changes above it, glide as one. */}
      <Glide>
        <div className="account-entry-line">
          <div className="account-entry-text">
            <h2 id={`${id}-heading`}>{heading}</h2>
            {status}
          </div>
          {action && (
            <button
              ref={toggleRef}
              type="button"
              className={`account-toggle${danger ? ' account-toggle--danger' : ''}`}
              aria-expanded={open}
              aria-disabled={busy ? true : undefined}
              aria-controls={open ? `${id}-form` : undefined}
              onClick={onToggle}
            >
              {action}
            </button>
          )}
        </div>
        {open && action && (
          <div ref={formRef} id={`${id}-form`} className="account-entry-form">
            {children}
          </div>
        )}
      </Glide>
    </section>
  );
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
function EmailEntry({
  details,
  setDetails,
  loadError,
  retry,
  cancelledByPassword,
  clearCancelledByPassword,
  onSent,
  onRemoved,
  onSessionEnded,
  onSending,
  ...entry
}: EntryProps &
  SendingProps & {
    details: AccountDetails | null;
    setDetails: (update: (current: AccountDetails | null) => AccountDetails | null) => void;
    loadError: string | null;
    retry: () => void;
    cancelledByPassword: boolean;
    clearCancelledByPassword: () => void;
    /** A link was sent: the form closes. */
    onSent: () => void;
    /** The address was removed (or the waiting one cancelled): the form closes. */
    onRemoved: () => void;
    onSessionEnded: () => void;
  }) {
  const api = useAccountApi();
  // Shown, and focused, after a removal: the form that had focus is gone.
  const [removedNote, setRemovedNote] = useState<{ stamp: string; text: string } | null>(null);
  const removedRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (removedNote) removedRef.current?.focus();
  }, [removedNote]);

  const fields: readonly FormField<EmailField>[] = [
    {
      name: 'email',
      label: details?.email ? 'New email address' : 'Email address',
      errorLabel: 'Email address',
      input: { name: 'email', type: 'email', autoComplete: 'email', autoCapitalize: 'none' },
    },
    PASSWORD_AGAIN,
  ];

  let status;
  if (loadError) {
    status = (
      <>
        <p className="form-error">{loadError}</p>
        <button type="button" className="button" onClick={retry}>
          Try again
        </button>
      </>
    );
  } else if (!details) {
    status = <p>Loading…</p>;
  } else {
    status = (
      <>
        {details.email ? (
          <p>
            Your email address is <strong>{details.email}</strong>. Password reset links go there.
          </p>
        ) : (
          <p>None yet. Without one, a forgotten password can’t be reset.</p>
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
          <p ref={removedRef} tabIndex={-1} className="stamp-note" data-stamp={removedNote.stamp}>
            {removedNote.text}
          </p>
        )}
      </>
    );
  }

  return (
    <KeyEntry
      {...entry}
      heading="Email address"
      status={status}
      action={
        details
          ? details.email || details.pendingEmail
            ? 'Change address'
            : 'Add an address'
          : undefined
      }
    >
      {details && (
        <>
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
              clearCancelledByPassword();
              setDetails((current) => current && { ...current, pendingEmail: email.trim() });
              onSent();
            }}
            onSessionEnded={onSessionEnded}
            onPendingChange={onSending}
          />
          {(details.email || details.pendingEmail) && (
            // Behind a disclosure, so removing isn't the first thing the form offers.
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
                      ? { stamp: 'Address removed', text: 'Your email address was removed.' }
                      : {
                          stamp: 'Link cancelled',
                          text: 'The waiting address was cancelled. Its link no longer works.',
                        },
                  );
                  setDetails(
                    (current) => current && { ...current, email: null, pendingEmail: null },
                  );
                  onRemoved();
                }}
                onSessionEnded={onSessionEnded}
                onPendingChange={onSending}
              />
            </details>
          )}
        </>
      )}
    </KeyEntry>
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
function PasswordEntry({
  onChanged,
  onSessionEnded,
  onSending,
  ...entry
}: EntryProps &
  SendingProps & {
    /** After a change: the form closes. */
    onChanged: () => void;
    onSessionEnded: () => void;
  }) {
  const api = useAccountApi();
  const [changed, setChanged] = useState(false);
  return (
    <KeyEntry
      {...entry}
      heading="Password"
      action="Change password"
      status={
        <>
          <p>Changing it logs you out on every other device.</p>
          <p aria-live="polite">
            {changed ? 'Your password was changed. Other devices were logged out.' : ''}
          </p>
        </>
      }
    >
      <AccountForm
        fields={PASSWORD_FIELDS}
        submitLabel="Save new password"
        pendingLabel="Saving…"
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
        onPendingChange={onSending}
      />
    </KeyEntry>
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
  onPendingChange?: (pending: boolean) => void;
}

/**
 * Says what goes, then asks for the password and for the username typed again. Typing is
 * the confirmation, so there is no second "Are you sure?": a password manager may fill in
 * the password, but never the username after it, so deleting always takes typing. Errors
 * work like `CredentialsForm`'s: a field error is linked to its input and the first is
 * focused; any other error is focused above the form.
 */
function DeleteAccountForm({
  username,
  onDeleted,
  onSessionEnded,
  onPendingChange,
}: DeleteAccountFormProps) {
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
    onPendingChange?.(true);
    setErrors(NO_DELETE_ERRORS);
    try {
      await deleteAccount(values.password);
    } catch (error) {
      setPending(false);
      onPendingChange?.(false);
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
    dropKeptFill();
    dropKeptCities();
    journeySlot.drop();
    dropShownResults();
    dropKeptVoyageOwnedBy(username);
    dropKeptLettersOwnedBy(username);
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
    <div className="account-danger">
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
  );
}

const FIELDS: readonly DeleteField[] = ['password', 'confirm'];

type InputProps = ComponentProps<'input'>;

export default AccountScreen;
