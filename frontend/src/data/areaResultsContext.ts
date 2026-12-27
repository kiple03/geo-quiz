import { createContext, useContext } from 'react';
import { areaResultsApi, type AreaResultsApi } from './areaResults';

/**
 * The API of "States and counties" for the screens below it. The app uses the real one (the
 * default); tests provide `fakeAreaResultsApi()` through `renderApp(path, { areaResults })`.
 */
export const AreaResultsApiContext = createContext<AreaResultsApi>(areaResultsApi);

export const useAreaResultsApi = (): AreaResultsApi => useContext(AreaResultsApiContext);
