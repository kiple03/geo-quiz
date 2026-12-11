import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AccountForm, type FormField } from '../auth/AccountForm';
import { useAuth } from '../auth/authContext';
import { newPasswordProblem, passwordHint } from '../auth/rules';
import { ApiError } from '../data/api';
import { useAccountApi } from '../data/accountContext';
import { useLinkToken } from './linkToken';
import { passwordResetState } from './passwordReset';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';

const FIELDS: readonly FormField<'password'>[] = [
  {
    name: 'password',
    label: 'New password',
    errorLabel: 'Password',
    hint: passwordHint,
    passwordScale: true,
    input: { name: 'password', type: 'password', autoComplete: 'new-password' },
  },
];

/**
 * Sets a new password with the link from a reset mail (ADR 0017). It doesn't log in: the
 * login screen comes next, with the username filled in, where password managers save the
 * new password.
 */
function ResetPasswordScreen() {
  const token = useLinkToken();
  const api = useAccountApi();
  const { state, sessionExpired } = useAuth();
  const navigate = useNavigate();
  const [expired, setExpired] = useState(false);
  const expiredNote = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (expired) expiredNote.current?.focus();
  }, [expired]);

  let content;
  if (!token) {
    content = (
      <p>
        This link isn’t complete. Open the link from the mail again, or{' '}
        <Link to="/forgot-password">ask for a new one</Link>.
      </p>
    );
  } else if (expired) {
    content = (
      <p ref={expiredNote} tabIndex={-1}>
        This link has expired or was already used.{' '}
        <Link to="/forgot-password">Ask for a new link</Link>.
      </p>
    );
  } else {
    content = (
      <AccountForm
        fields={FIELDS}
        submitLabel="Set new password"
        pendingLabel="Saving…"
        pendingNote="Saving your new password…"
        validate={({ password }) => {
          const problem = newPasswordProblem(password);
          return problem ? { password: problem } : {};
        }}
        submit={async ({ password }) => {
          const { username } = await api.resetPassword(token, password);
          // Every session of the account has ended, this browser's too if it was one.
          if (
            state.status === 'user' &&
            state.user.username.toLowerCase() === username.toLowerCase()
          ) {
            sessionExpired();
          }
          void navigate('/login', { replace: true, state: passwordResetState(username) });
        }}
        onError={(error) => {
          const bad = error instanceof ApiError && error.fieldErrors.token !== undefined;
          if (bad) setExpired(true);
          return bad;
        }}
      />
    );
  }
  return (
    <section className="auth-screen auth-screen--card">
      <PageTitle title={pageTitle('Set a new password')} />
      <h1>Set a new password</h1>
      {content}
    </section>
  );
}

export default ResetPasswordScreen;
