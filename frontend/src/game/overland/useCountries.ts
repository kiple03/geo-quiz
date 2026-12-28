import { useCallback } from 'react';
import type { GameData } from '../../data/load';

/** A country's name, and where its capital is: the same functions while the data is. */
export function useCountries({ countriesById }: GameData) {
  const nameOf = useCallback((id: string) => countriesById.get(id)?.name ?? id, [countriesById]);
  const capitalOf = useCallback(
    (id: string) => countriesById.get(id)?.capitalPositions[0],
    [countriesById],
  );
  return { nameOf, capitalOf };
}
