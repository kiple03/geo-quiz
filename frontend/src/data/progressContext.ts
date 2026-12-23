import { createContext, useContext } from 'react';
import { progressApi, type ProgressApi } from './progress';

/**
 * The progress API (ADR 0057) for the screens below it. The app uses the real one (the
 * default); tests provide `fakeProgressApi()` through `renderApp(path, { progress })`.
 */
export const ProgressApiContext = createContext<ProgressApi>(progressApi);

export const useProgressApi = (): ProgressApi => useContext(ProgressApiContext);
