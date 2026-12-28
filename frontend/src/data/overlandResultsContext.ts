import { createContext, useContext } from 'react';
import { overlandResultsApi, type OverlandResultsApi } from './overlandResults';

/**
 * The API of Overland for the screens below it. The app uses the real one (the default); tests
 * provide `fakeOverlandResultsApi()` through `renderApp(path, { overlandResults })`.
 */
export const OverlandResultsApiContext = createContext<OverlandResultsApi>(overlandResultsApi);

export const useOverlandResultsApi = (): OverlandResultsApi =>
  useContext(OverlandResultsApiContext);
