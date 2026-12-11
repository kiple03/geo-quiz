import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/authContext';
import { CredentialsForm } from '../auth/CredentialsForm';
import { authLinkState } from '../auth/returnTo';
import { loginErrors } from '../auth/rules';
import { Compass } from './motifs/Compass';
import { shake } from './motifs/shake';
import { passwordResetFor } from './passwordReset';
import SignedInNote from './SignedInNote';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';

/**
 * Logging in. After a password reset (ADR 0017) a note says so, takes the focus (so
 * screen readers read it) and the username is filled in; the note shows once. The
 * card's compass (ADR 0018) spins, and the card shakes, when a login is turned down.
 */
function LoginScreen() {
  const { state, login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [resetFor] = useState(() => passwordResetFor(location.state));
  const resetNote = useRef<HTMLParagraphElement>(null);
  const card = useRef<HTMLElement>(null);
  const [lost, setLost] = useState(0);
  useEffect(() => {
    if (!resetFor) return;
    resetNote.current?.focus();
    // Out of the history entry, so a reload or "Back" doesn't show it again.
    void navigate(
      { pathname: location.pathname, search: location.search },
      { replace: true, state: null },
    );
    // Only once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section ref={card} className="auth-screen auth-screen--card auth-screen--compass">
      <Compass lost={lost} />
      <PageTitle title={pageTitle('Log in')} />
      <h1>Log in</h1>
      {state.status === 'user' ? (
        <SignedInNote username={state.user.username} />
      ) : (
        <>
          {resetFor && (
            <p ref={resetNote} className="stamp-note" data-stamp="Password changed" tabIndex={-1}>
              Your password was changed. Log in with your new password.
            </p>
          )}
          <CredentialsForm
            submitLabel="Log in"
            pendingLabel="Logging in…"
            passwordAutoComplete="current-password"
            initialUsername={resetFor ?? ''}
            validate={loginErrors}
            submit={login}
            onRejected={() => {
              setLost((n) => n + 1);
              shake(card.current);
            }}
          />
          <p className="auth-switch">
            <Link to="/forgot-password">Forgot your password?</Link>
          </p>
          <p className="auth-switch">
            No account yet?{' '}
            <Link to="/register" state={authLinkState(location)}>
              Register
            </Link>
          </p>
        </>
      )}
    </section>
  );
}

export default LoginScreen;
