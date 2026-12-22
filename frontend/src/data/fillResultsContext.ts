import { createContext, useContext } from 'react';
import { fillResultsApi, type FillResultsApi } from './fillResults';

/**
 * Fill the map's API for the screens below it. The app uses the real one (the default); tests
 * provide `fakeFillResultsApi()` through `renderApp(path, { fill })`.
 */
export const FillResultsApiContext = createContext<FillResultsApi>(fillResultsApi);

export const useFillResultsApi = (): FillResultsApi => useContext(FillResultsApiContext);
