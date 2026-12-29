import type { ReactNode } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, type InitialEntry } from 'react-router';
import App from '../app/App';
import type { AccountApi } from '../data/account';
import { AccountApiContext } from '../data/accountContext';
import { AuthProvider } from '../auth/AuthProvider';
import type { AreaResultsApi } from '../data/areaResults';
import { AreaResultsApiContext } from '../data/areaResultsContext';
import { AreaLoadersContext, type AreaLoaders } from '../data/areasData';
import type { AuthApi } from '../data/auth';
import type { CityResultsApi } from '../data/cityResults';
import { CityResultsApiContext } from '../data/cityResultsContext';
import type { FillResultsApi } from '../data/fillResults';
import { FillResultsApiContext } from '../data/fillResultsContext';
import { GameDataProvider } from '../data/GameDataProvider';
import type { LeaderboardsApi } from '../data/leaderboards';
import { LeaderboardsApiContext } from '../data/leaderboardsContext';
import type { LetterResultsApi } from '../data/letterResults';
import { LetterResultsApiContext } from '../data/letterResultsContext';
import type { DatasetLoaders } from '../data/load';
import type { OverlandResultsApi } from '../data/overlandResults';
import { OverlandResultsApiContext } from '../data/overlandResultsContext';
import type { PlayersApi } from '../data/players';
import { PlayersApiContext } from '../data/playersContext';
import type { ProgressApi } from '../data/progress';
import { ProgressApiContext } from '../data/progressContext';
import type { RoundsApi } from '../data/rounds';
import type { StatisticsApi } from '../data/statistics';
import { StatisticsApiContext } from '../data/statisticsContext';
import type { VoyageApi } from '../data/voyage';
import { VoyageApiContext } from '../data/voyageContext';
import { createTrialVoyageApi } from '../data/voyageTrial/trialVoyage';
import { introSeen, markIntroSeen } from '../settings/intro';
import { RoundsApiContext } from '../data/roundsContext';
import {
  fakeAccountApi,
  fakeAreaResultsApi,
  fixtureAreaLoaders,
  fakeAuthApi,
  fakeCityResultsApi,
  fakeOverlandResultsApi,
  fakeFillResultsApi,
  fakeLeaderboardsApi,
  fakeLetterResultsApi,
  fakePlayersApi,
  fakeProgressApi,
  fakeRoundsApi,
  fakeStatisticsApi,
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
  /** Replaces some Fill the map calls; by default saving works and the board is empty. */
  fill?: Partial<FillResultsApi>;
  /** Replaces some loaders of the counties and states; by default the real files. */
  areaLoaders?: Partial<AreaLoaders>;
  /** Replaces some calls of "States and counties"; by default saving works, no board has anyone. */
  areaResults?: Partial<AreaResultsApi>;
  /** Replaces some calls of A to Z; by default no letter has been played. */
  letterResults?: Partial<LetterResultsApi>;
  /** Replaces some calls of Find the city; by default saving works. */
  cityResults?: Partial<CityResultsApi>;
  /** Replaces some calls of Overland; by default saving works. */
  overlandResults?: Partial<OverlandResultsApi>;
  /** Replaces the player's globe; by default nothing is found yet. */
  progress?: Partial<ProgressApi>;
  /** Replaces other players' pages; by default there is no player. */
  players?: Partial<PlayersApi>;
  /** Replaces the admin's statistics; the admin is `auth`'s user with `admin: true`. */
  statistics?: Partial<StatisticsApi>;
  /** Replaces some voyage calls; by default the made-up week, before today's round. */
  voyage?: Partial<VoyageApi>;
  /** A browser that never showed the intro (ADR 0051); by default it has. */
  firstVisit?: boolean;
  /** Rendered beside the app, in its router (e.g. a Back button). */
  beside?: ReactNode;
}

/** Renders the whole app at `path`, with the same providers as main.tsx. */
export function renderApp(
  path: InitialEntry = '/',
  {
    loaders,
    auth,
    rounds,
    leaderboards,
    account,
    fill,
    areaLoaders,
    areaResults,
    letterResults,
    cityResults,
    overlandResults,
    progress,
    players,
    statistics,
    voyage,
    firstVisit = false,
    beside,
  }: RenderAppOptions = {},
) {
  if (!firstVisit && !introSeen()) markIntroSeen();
  return render(
    <GameDataProvider loaders={{ ...fixtureLoaders, ...loaders }}>
      <AuthProvider api={{ ...fakeAuthApi(), ...auth }}>
        <RoundsApiContext value={{ ...fakeRoundsApi(), ...rounds }}>
          <LeaderboardsApiContext value={{ ...fakeLeaderboardsApi(), ...leaderboards }}>
            <AccountApiContext value={{ ...fakeAccountApi(), ...account }}>
              <FillResultsApiContext value={{ ...fakeFillResultsApi(), ...fill }}>
                <ProgressApiContext value={{ ...fakeProgressApi(), ...progress }}>
                  <PlayersApiContext value={{ ...fakePlayersApi(), ...players }}>
                    <VoyageApiContext value={{ ...createTrialVoyageApi(), ...voyage }}>
                      <AreaLoadersContext value={{ ...fixtureAreaLoaders, ...areaLoaders }}>
                        <AreaResultsApiContext value={{ ...fakeAreaResultsApi(), ...areaResults }}>
                          <StatisticsApiContext value={{ ...fakeStatisticsApi(), ...statistics }}>
                            <LetterResultsApiContext
                              value={{ ...fakeLetterResultsApi(), ...letterResults }}
                            >
                              <CityResultsApiContext
                                value={{ ...fakeCityResultsApi(), ...cityResults }}
                              >
                                <OverlandResultsApiContext
                                  value={{ ...fakeOverlandResultsApi(), ...overlandResults }}
                                >
                                  <MemoryRouter initialEntries={[path]}>
                                    <App />
                                    {beside}
                                  </MemoryRouter>
                                </OverlandResultsApiContext>
                              </CityResultsApiContext>
                            </LetterResultsApiContext>
                          </StatisticsApiContext>
                        </AreaResultsApiContext>
                      </AreaLoadersContext>
                    </VoyageApiContext>
                  </PlayersApiContext>
                </ProgressApiContext>
              </FillResultsApiContext>
            </AccountApiContext>
          </LeaderboardsApiContext>
        </RoundsApiContext>
      </AuthProvider>
    </GameDataProvider>,
  );
}
