import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AccountForm, type FormField } from '../auth/AccountForm';
import { useAccountApi } from '../data/accountContext';
import { Bottle } from './motifs/Bottle';
import Glide from '../ui/Glide';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';

const FIELDS: readonly FormField<'account'>[] = [
  {
    name: 'account',
    label: 'Username or email address',
    errorLabel: 'Username or email address',
    input: {
      name: 'username',
      type: 'text',
      autoComplete: 'username',
      autoCapitalize: 'none',
      maxLength: 254,
    },
  },
];

/**
 * Asks for a password reset link (ADR 0017). The answer is the same whether or not a mail
 * was sent, so the page never tells which accounts or addresses exist; so does the
 * card's message in a bottle (ADR 0018), which drifts off either way.
 */
function ForgotPasswordScreen() {
  const api = useAccountApi();
  const [sent, setSent] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (sent) note.current?.focus();
  }, [sent]);

  return (
    <section className="auth-screen auth-screen--card">
      <PageTitle title={pageTitle('Forgot your password?')} />
      <h1>Forgot your password?</h1>
      <Bottle sent={sent} />
      <Glide>
        {sent ? (
          <>
            <p ref={note} tabIndex={-1}>
              If that account has a confirmed email address, we sent a link to it. It works for 30
              minutes. If no mail arrives, check your spam folder.
            </p>
            <p className="auth-switch">
              <Link to="/login">Back to log in</Link>
            </p>
          </>
        ) : (
          <>
            <p className="auth-intro">
              We’ll send a link to set a new password to your account’s email address. Only accounts
              with a confirmed email address can be reset.
            </p>
            <AccountForm
              fields={FIELDS}
              submitLabel="Send reset link"
              pendingLabel="Sending…"
              pendingNote="Sending the link…"
              validate={({ account }) => (account.trim() ? {} : { account: 'is required' })}
              submit={({ account }) => api.requestPasswordReset(account.trim())}
              onDone={() => setSent(true)}
            />
            <p className="auth-switch">
              Remember it? <Link to="/login">Log in</Link>
            </p>
          </>
        )}
      </Glide>
    </section>
  );
}

export default ForgotPasswordScreen;
