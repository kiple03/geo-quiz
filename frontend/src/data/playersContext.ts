import { createContext, useContext } from 'react';
import { playersApi, type PlayersApi } from './players';

/**
 * The players' pages API (ADR 0060) for the screens below it. The app uses the real one (the
 * default); tests provide `fakePlayersApi()` through `renderApp(path, { players })`.
 */
export const PlayersApiContext = createContext<PlayersApi>(playersApi);

export const usePlayersApi = (): PlayersApi => useContext(PlayersApiContext);
