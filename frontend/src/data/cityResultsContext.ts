import { createContext, useContext } from 'react';
import { cityResultsApi, type CityResultsApi } from './cityResults';

/**
 * The API of Find the city for the screens below it. The app uses the real one (the default);
 * tests provide `fakeCityResultsApi()` through `renderApp(path, { cityResults })`.
 */
export const CityResultsApiContext = createContext<CityResultsApi>(cityResultsApi);

export const useCityResultsApi = (): CityResultsApi => useContext(CityResultsApiContext);
