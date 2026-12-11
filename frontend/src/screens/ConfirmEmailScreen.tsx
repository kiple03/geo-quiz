import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AccountForm } from '../auth/AccountForm';
import { ApiError } from '../data/api';
import { useAccountApi } from '../data/accountContext';
import { useLinkToken } from './linkToken';
import { Envelope } from './motifs/Envelope';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';

type Outcome =
  { kind: 'confirmed'; email: string; at: Date } | { kind: 'expired' } | { kind: 'taken' };

/**
 * Confirms an email address with the link from its mail (ADR 0017). It takes a button
 * press, so a mail scanner that opens the link can't confirm it. No login needed: the
 * link may be opened on another device. The card shows the mail as an envelope (ADR
 * 0018) that gets a postmark once confirmed.
 */
function ConfirmEmailScreen() {
  const token = useLinkToken();
  const api = useAccountApi();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (outcome) note.current?.focus();
  }, [outcome]);

  let content;
  if (!token) {
    content = (
      <p>
        This link isn’t complete. Open the link from the mail again, or ask for a new one on{' '}
        <Link to="/account">your account page</Link>.
      </p>
    );
  } else if (outcome?.kind === 'confirmed') {
    content = (
      <>
        <p ref={note} tabIndex={-1}>
          <strong>{outcome.email}</strong> is now your account’s email address. If you forget your
          password, you can reset it with this address.
        </p>
        <p className="auth-switch">
          <Link to="/account">Go to your account</Link>
        </p>
      </>
    );
  } else if (outcome?.kind === 'expired') {
    content = (
      <p ref={note} tabIndex={-1}>
        This link has expired or was already used. Ask for a new one on{' '}
        <Link to="/account">your account page</Link>.
      </p>
    );
  } else {
    content = (
      <>
        {outcome?.kind === 'taken' && (
          <p ref={note} className="form-error" tabIndex={-1}>
            That email address is already on another account. Remove it there first, then use this
            link again.
          </p>
        )}
        <p className="auth-intro">
          Confirm the address this link was sent to, so you can reset your password with it.
        </p>
        <AccountForm
          fields={[]}
          submitLabel="Confirm email address"
          pendingLabel="Confirming…"
          pendingNote="Confirming your email address…"
          validate={() => ({})}
          submit={async () => {
            const { email } = await api.confirmEmail(token);
            setOutcome({ kind: 'confirmed', email, at: new Date() });
          }}
          onError={(error) => {
            if (!(error instanceof ApiError) || !error.reachedApi) return false;
            if (error.fieldErrors.token !== undefined) setOutcome({ kind: 'expired' });
            else if (error.status === 409) setOutcome({ kind: 'taken' });
            else return false;
            return true;
          }}
        />
      </>
    );
  }
  return (
    <section className="auth-screen auth-screen--card">
      <PageTitle title={pageTitle('Confirm your email address')} />
      <h1>Confirm your email address</h1>
      {token && outcome?.kind !== 'expired' && (
        <Envelope
          postmarked={
            outcome?.kind === 'confirmed' ? { address: outcome.email, date: outcome.at } : null
          }
        />
      )}
      {content}
    </section>
  );
}

export default ConfirmEmailScreen;
