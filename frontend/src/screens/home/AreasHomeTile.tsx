import { Link } from 'react-router';
import { AREAS_ID, AREAS_TITLE } from '../../game/areas/areaGames';
import FoldedMap from '../../game/areas/FoldedMap';
import RoughBorder from '../../ui/RoughBorder';

/** "States and counties" on the home page (ADR 0069): the two countries' folded maps. */
function AreasHomeTile() {
  return (
    <Link className="home-tile home-tile--areas tint-sky" to={`/games/${AREAS_ID}`}>
      <RoughBorder seed={11} />
      <span className="areas-picture">
        <FoldedMap country="us" className="areas-picture-us" />
        <FoldedMap country="no" className="areas-picture-no" />
      </span>
      <span className="home-tile-name">{AREAS_TITLE}</span>
    </Link>
  );
}

export default AreasHomeTile;
