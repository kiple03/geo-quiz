import { createContext, useContext } from 'react';
import type { VoyageApi } from './voyage';
import { createTrialVoyageApi } from './voyageTrial/trialVoyage';

/** The voyage for the screens below it: a made-up week for now, until the server has one. */
export const VoyageApiContext = createContext<VoyageApi>(createTrialVoyageApi());

export const useVoyageApi = (): VoyageApi => useContext(VoyageApiContext);
