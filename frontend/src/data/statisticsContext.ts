import { createContext, useContext } from 'react';
import { statisticsApi, type StatisticsApi } from './statistics';

/**
 * The statistics API (ADR 0071) for the screens below it. The app uses the real one (the
 * default); tests provide their own through `renderApp(path, { statistics })`.
 */
export const StatisticsApiContext = createContext<StatisticsApi>(statisticsApi);

export const useStatisticsApi = (): StatisticsApi => useContext(StatisticsApiContext);
