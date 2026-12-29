import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../auth/authContext';
import { CredentialsForm } from '../auth/CredentialsForm';
import { authLinkState } from '../auth/returnTo';
import { passwordHint, registerErrors, usernameHint } from '../auth/rules';
import type { Credentials } from '../data/auth';
import { dropKeptFillOwnedBy } from '../game/fill/keptGame';
import { dropKeptCitiesOwnedBy } from '../game/cities/keptCities';
import { journeySlot } from '../game/overland/keptJourney';
import { dropKeptLettersOwnedBy } from '../game/letters/keptLetters';
import { dropKeptVoyageOwnedBy } from '../game/voyage/keptVoyage';
import { dropPendingRoundOwnedBy } from '../game/pendingRound';
import { dropShownResultsOwnedBy } from '../game/shownResults';
import { Island } from '../ui/Island';
import SignedInNote from './SignedInNote';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';

/** The island waits for a pause in typing before it grows again. */
const ISLAND_DELAY = 180;

/**
 * Registering. The player's island (ADR 0018) grows from the username as it is typed:
 * the mark they will carry in the header's menu and on their leaderboard row.
 */
function RegisterScreen() {
  const { state, register } = useAuth();
  const location = useLocation();
  const [typed, setTyped] = useState('');
  const [islandName, setIslandName] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setIslandName(typed), ISLAND_DELAY);
    return () => clearTimeout(timer);
  }, [typed]);
  // A new account: a round kept for a deleted account of the same name isn't theirs.
  const submit = async (credentials: Credentials) => {
    const user = await register(credentials);
    dropPendingRoundOwnedBy(user.username);
    dropKeptFillOwnedBy(user.username);
    dropKeptVoyageOwnedBy(user.username);
    dropKeptLettersOwnedBy(user.username);
    dropKeptCitiesOwnedBy(user.username);
    journeySlot.dropOwnedBy(user.username);
    dropShownResultsOwnedBy(user.username);
  };
  return (
    <section className="auth-screen auth-screen--card">
      <PageTitle title={pageTitle('Register')} />
      <h1>Register</h1>
      {state.status === 'user' ? (
        <SignedInNote username={state.user.username} />
      ) : (
        <>
          <p className="auth-intro">
            No email needed to start. Add one on your account page later, so a forgotten password
            can be reset.
          </p>
          <Island name={islandName} lettered className="register-island" />
          <CredentialsForm
            submitLabel="Register"
            pendingLabel="Registering…"
            passwordAutoComplete="new-password"
            hints={{ username: usernameHint, password: passwordHint }}
            validate={registerErrors}
            submit={submit}
            onValuesChange={({ username }) => setTyped(username)}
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
