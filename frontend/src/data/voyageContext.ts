import { createContext, useContext } from 'react';
import type { VoyageApi } from './voyage';
import { voyageApi } from './voyageApi';

/** The voyage for the screens below it: the server's, unless a provider says otherwise. */
export const VoyageApiContext = createContext<VoyageApi>(voyageApi);

export const useVoyageApi = (): VoyageApi => useContext(VoyageApiContext);
