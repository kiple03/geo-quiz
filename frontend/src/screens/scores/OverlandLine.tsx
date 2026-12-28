import { Link } from 'react-router';
import { topJourney } from '../../data/overlandResults';
import {
  extraText,
  LENGTH_LABELS,
  OVERLAND_ID,
  OVERLAND_TITLE,
  overlandSearchFor,
} from '../../game/overland/overlandGames';
import { useOverlandBests } from '../../game/overland/useOverlandBests';
import { Duration } from './ScoresParts';

/** The line of Overland (ADR 0080): its best journey. It leads to its start page. */
function OverlandLine() {
  const { bests } = useOverlandBests();
  const best = topJourney(bests ?? []);
  return (
    <tr>
      <td className="scores-lead">
        <span className="scores-lead-line">
          <Link
            to={{
              pathname: `/games/${OVERLAND_ID}`,
              search: best ? overlandSearchFor(best.length) : '',
            }}
            className="scores-lead-text scores-game-link"
          >
            {OVERLAND_TITLE}
          </Link>
        </span>
        {best && (
          <span className="scores-sub">
            best: {LENGTH_LABELS[best.length].toLowerCase()}, {extraText(best.extra)}
          </span>
        )}
      </td>
      {best ? (
        <>
          <td className="scores-number">
            <strong>{best.extra === 0 ? 'Perfect' : `+${best.extra}`}</strong>
          </td>
          <td className="scores-number scores-time">
            <Duration ms={best.durationMs} />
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

export default OverlandLine;
