import { render } from '@testing-library/react';
import { MemoryRouter, type InitialEntry } from 'react-router';
import App from '../app/App';
import type { AccountApi } from '../data/account';
import { AccountApiContext } from '../data/accountContext';
import { AuthProvider } from '../auth/AuthProvider';
import type { AuthApi } from '../data/auth';
import { GameDataProvider } from '../data/GameDataProvider';
import type { LeaderboardsApi } from '../data/leaderboards';
import { LeaderboardsApiContext } from '../data/leaderboardsContext';
import type { DatasetLoaders } from '../data/load';
import type { RoundsApi } from '../data/rounds';
import { RoundsApiContext } from '../data/roundsContext';
import {
  fakeAccountApi,
  fakeAuthApi,
  fakeLeaderboardsApi,
  fakeRoundsApi,
  fixtureLoaders,
} from './fixtures';

interface RenderAppOptions {
  /** Replaces some dataset loaders; the others resolve with the fixture data. */
  loaders?: Partial<DatasetLoaders>;
  /** Replaces some account calls; by default nobody is logged in (`fakeAuthApi`). */
  auth?: Partial<AuthApi>;
  /** Replaces some saved-rounds calls; by default saving works (`fakeRoundsApi`). */
  rounds?: Partial<RoundsApi>;
  /** Replaces the leaderboard call; by default every board is empty. */
  leaderboards?: Partial<LeaderboardsApi>;
  /** Replaces some email and password calls; by default they all work. */
  account?: Partial<AccountApi>;
}

/** Renders the whole app at `path`, with the same providers as main.tsx. */
export function renderApp(
  path: InitialEntry = '/',
  { loaders, auth, rounds, leaderboards, account }: RenderAppOptions = {},
) {
  return render(
    <GameDataProvider loaders={{ ...fixtureLoaders, ...loaders }}>
      <AuthProvider api={{ ...fakeAuthApi(), ...auth }}>
        <RoundsApiContext value={{ ...fakeRoundsApi(), ...rounds }}>
          <LeaderboardsApiContext value={{ ...fakeLeaderboardsApi(), ...leaderboards }}>
            <AccountApiContext value={{ ...fakeAccountApi(), ...account }}>
              <MemoryRouter initialEntries={[path]}>
                <App />
              </MemoryRouter>
            </AccountApiContext>
          </LeaderboardsApiContext>
        </RoundsApiContext>
      </AuthProvider>
    </GameDataProvider>,
  );
}
