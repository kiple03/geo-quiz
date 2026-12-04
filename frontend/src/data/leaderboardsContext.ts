import { createContext, useContext } from 'react';
import { leaderboardsApi, type LeaderboardsApi } from './leaderboards';

/**
 * The leaderboard API for the screens below it. The app uses the real one (the default);
 * tests provide `fakeLeaderboardsApi()` through `renderApp(path, { leaderboards })`.
 */
export const LeaderboardsApiContext = createContext<LeaderboardsApi>(leaderboardsApi);

export const useLeaderboardsApi = (): LeaderboardsApi => useContext(LeaderboardsApiContext);
