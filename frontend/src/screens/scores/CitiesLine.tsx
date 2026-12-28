import { Link } from 'react-router';
import { topCityBest } from '../../data/cityResults';
import {
  CHOICE_LABELS,
  CITIES_ID,
  CITIES_TITLE,
  cityAreaLabel,
  citySearchFor,
} from '../../game/cities/cityGames';
import { useCityBests } from '../../game/cities/useCityBests';
import { formatKm } from '../../map/distance';
import { Score } from './ScoresParts';

/** The line of Find the city (ADR 0078): its best round. It leads to its start page. */
function CitiesLine() {
  const { bests } = useCityBests();
  const best = topCityBest(bests ?? []);
  const search = best ? citySearchFor({ region: best.region, choice: best.level }) : '';
  return (
    <tr>
      <td className="scores-lead">
        <span className="scores-lead-line">
          <Link
            to={{ pathname: `/games/${CITIES_ID}`, search }}
            className="scores-lead-text scores-game-link"
          >
            {CITIES_TITLE}
          </Link>
        </span>
        {best && (
          <span className="scores-sub">
            best: {cityAreaLabel(best)}, {CHOICE_LABELS[best.level].toLowerCase()}
          </span>
        )}
      </td>
      {best ? (
        <>
          <td className="scores-number">
            <Score round={{ score: best.found, total: 10 }} />
          </td>
          <td className="scores-number scores-time">
            {formatKm(best.km)}
            {'\u00a0'}km
          </td>
        </>
      ) : (
        <td colSpan={2} className="scores-number scores-none">
          {bests !== null ? 'not played yet' : ''}
        </td>
      )}
      <td className="scores-wide" />
    </tr>
  );
}

export default CitiesLine;
