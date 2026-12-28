import { FILL_ID, FILL_TITLE, formatFillClock } from '../../game/fill/fillSettings';
import { useFillBests } from '../../game/fill/useFillBests';
import { findRegionByName } from '../../game/regions';
import { sumOf, topShare } from './bestLines';
import GameLine from './GameLine';

/** Fill the map's line (ADR 0047): its best map over every setting. */
function FillLine() {
  const { bests } = useFillBests();
  const best = topShare((bests ?? []).map((b) => ({ ...b.best, score: b.best.found })));
  const area = best?.region ? findRegionByName(best.region)?.label : 'Whole world';
  return (
    <GameLine
      id={FILL_ID}
      title={FILL_TITLE}
      loaded={bests !== null}
      played={sumOf(bests ?? [])}
      best={
        best && {
          ...best,
          time: formatFillClock(best.durationMs),
          on: `${area}, ${best.hard ? 'hard' : 'normal'}`,
        }
      }
    />
  );
}

export default FillLine;
