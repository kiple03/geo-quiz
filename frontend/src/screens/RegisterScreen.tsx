import { Link, useLocation } from 'react-router';
import { useAuth } from '../auth/authContext';
import { CredentialsForm } from '../auth/CredentialsForm';
import { authLinkState } from '../auth/returnTo';
import { passwordHint, registerErrors, usernameHint } from '../auth/rules';
import type { Credentials } from '../data/auth';
import { dropPendingRoundOwnedBy } from '../game/pendingRound';
import SignedInNote from './SignedInNote';

function RegisterScreen() {
  const { state, register } = useAuth();
  const location = useLocation();
  // A new account: a round kept for a deleted account of the same name isn't theirs.
  const submit = async (credentials: Credentials) => {
    const user = await register(credentials);
    dropPendingRoundOwnedBy(user.username);
  };
  return (
    <section className="auth-screen auth-screen--card">
      <h1>Register</h1>
      {state.status === 'user' ? (
        <SignedInNote username={state.user.username} />
      ) : (
        <>
          <p className="auth-intro">
            No email needed to start. Add one on your account page later, so a forgotten password
            can be reset.
          </p>
          <CredentialsForm
            submitLabel="Register"
            pendingLabel="Registering…"
            passwordAutoComplete="new-password"
            hints={{ username: usernameHint, password: passwordHint }}
            validate={registerErrors}
            submit={submit}
          />
          <p className="auth-switch">
            Already have an account?{' '}
            <Link to="/login" state={authLinkState(location)}>
              Log in
            </Link>
          </p>
        </>
      )}
    </section>
  );
}

export default RegisterScreen;
