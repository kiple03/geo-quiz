import { useMemo } from 'react';
import type { AreaResultsApi } from './areaResults';
import { useAreaResultsApi } from './areaResultsContext';
import type { FillResultsApi } from './fillResults';
import { useFillResultsApi } from './fillResultsContext';

/** The APIs of the games with results of their own, by the game's id (ADR 0074). */
export interface OwnResultsApis {
  fill: FillResultsApi;
  areas: AreaResultsApi;
}

/** Always the same object while the APIs are the same, so it can be an effect's dependency. */
export function useOwnResultsApis(): OwnResultsApis {
  const fill = useFillResultsApi();
  const areas = useAreaResultsApi();
  return useMemo(() => ({ fill, areas }), [fill, areas]);
}
