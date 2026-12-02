import { Link, useLocation } from 'react-router';
import { useAuth } from '../auth/authContext';
import { CredentialsForm } from '../auth/CredentialsForm';
import { authLinkState } from '../auth/returnTo';
import { loginErrors } from '../auth/rules';
import SignedInNote from './SignedInNote';

function LoginScreen() {
  const { state, login } = useAuth();
  const location = useLocation();
  return (
    <section className="auth-screen">
      <h1>Log in</h1>
      {state.status === 'user' ? (
        <SignedInNote username={state.user.username} />
      ) : (
        <>
          <CredentialsForm
            submitLabel="Log in"
            pendingLabel="Logging in…"
            passwordAutoComplete="current-password"
            validate={loginErrors}
            submit={login}
          />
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
