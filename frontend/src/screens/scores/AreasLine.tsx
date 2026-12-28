import { AREAS_ID, AREAS_TITLE, areaGameText } from '../../game/areas/areaGames';
import { useAreaBests } from '../../game/areas/useAreaBests';
import { formatFillClock } from '../../game/fill/fillSettings';
import { sumOf, topShare } from './bestLines';
import GameLine from './GameLine';

/** The line of "States and counties" (ADR 0069): its best over both countries and games. */
function AreasLine() {
  const { bests } = useAreaBests();
  const best = topShare((bests ?? []).map((b) => b.best));
  return (
    <GameLine
      id={AREAS_ID}
      title={AREAS_TITLE}
      loaded={bests !== null}
      played={sumOf(bests ?? [])}
      best={best && { ...best, time: formatFillClock(best.durationMs), on: areaGameText(best) }}
    />
  );
}

export default AreasLine;
