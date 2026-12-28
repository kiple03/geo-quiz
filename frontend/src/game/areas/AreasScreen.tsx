import { useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { useAreaData } from '../../data/areasData';
import { useAreaResultsApi } from '../../data/areaResultsContext';
import { LeaderboardsApiContext } from '../../data/leaderboardsContext';
import { FillResultsApiContext } from '../../data/fillResultsContext';
import { RoundsApiContext } from '../../data/roundsContext';
import { warmPaper } from '../../map/paper/paperPress';
import { autoAdvanceFor, useSpeedrun } from '../../settings/speedrun';
import { FillPage } from '../fill/FillScreen';
import { RoundScreen } from '../GameScreen';
import { areaRoundConfig, areaSettingsFromSearch, findModeId } from './areaGames';
import { findModeFor } from './findMode';
import { areaFillApi, areaPlacesApi, areaRoundsApi } from './resultsApis';

/**
 * `/play/states-and-counties` (ADR 0069): finding, or Fill the map, on the counties of Norway or
 * the states of the US. The pages of the countries' games, on other places and saved elsewhere.
 */
function AreasScreen() {
  useEffect(warmPaper, []);
  const [searchParams] = useSearchParams();
  const { country, game } = areaSettingsFromSearch(searchParams);
  const dataState = useAreaData(country);
  const api = useAreaResultsApi();
  const rounds = useMemo(() => areaRoundsApi(api), [api]);
  const places = useMemo(() => areaPlacesApi(api), [api]);
  const fill = useMemo(() => areaFillApi(api, country), [api, country]);
  const autoAdvanceMs = autoAdvanceFor(useSpeedrun().choice);
  const config = useMemo(
    () => ({ ...areaRoundConfig(country), autoAdvanceMs }),
    [country, autoAdvanceMs],
  );
  const settings = useMemo(() => ({ region: null, hard: false, country }), [country]);

  if (game === 'fill') {
    return (
      <FillResultsApiContext value={fill}>
        <FillPage settings={settings} dataState={dataState} />
      </FillResultsApiContext>
    );
  }
  return (
    <RoundsApiContext value={rounds}>
      <LeaderboardsApiContext value={places}>
        <RoundScreen
          mode={findModeFor(findModeId(country))!}
          config={config}
          dataState={dataState}
        />
      </LeaderboardsApiContext>
    </RoundsApiContext>
  );
}

export default AreasScreen;
