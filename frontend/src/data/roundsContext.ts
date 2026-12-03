import { createContext, useContext } from 'react';
import { roundsApi, type RoundsApi } from './rounds';

/**
 * The saved-rounds API for the screens below it. The app uses the real one (the
 * default); tests provide `fakeRoundsApi()` through `renderApp(path, { rounds })`.
 */
export const RoundsApiContext = createContext<RoundsApi>(roundsApi);

export const useRoundsApi = (): RoundsApi => useContext(RoundsApiContext);
