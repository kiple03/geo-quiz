import { createContext, useContext } from 'react';
import type { VoyageApi } from './voyage';
import { trialVoyageApi } from './voyageTrial/trialVoyage';

/** The voyage for the screens below it: a made-up week for now, until the server has one. */
export const VoyageApiContext = createContext<VoyageApi>(trialVoyageApi);

export const useVoyageApi = (): VoyageApi => useContext(VoyageApiContext);
