import { createContext, useContext } from 'react';
import { letterResultsApi, type LetterResultsApi } from './letterResults';

/**
 * The API of A to Z for the screens below it. The app uses the real one (the default); tests
 * provide `fakeLetterResultsApi()` through `renderApp(path, { letterResults })`.
 */
export const LetterResultsApiContext = createContext<LetterResultsApi>(letterResultsApi);

export const useLetterResultsApi = (): LetterResultsApi => useContext(LetterResultsApiContext);
