import { Link } from 'react-router';
import { useAuth } from '../../auth/authContext';
import { fillSearchFor, FILL_ID } from '../../game/fill/fillSettings';
import { waitingFill } from '../../game/fill/keptGame';
import { homeTiles, type FillTile } from '../../game/modes/tiles';
import RoughBorder from '../../ui/RoughBorder';
import TilePicture from './TilePicture';

interface FillHomeTileProps {
  tile: FillTile;
  /** The regions chosen in the book: one, or none for the whole world. */
  regions: readonly string[];
  /** The region the picture shows (its slug, or WORLD). */
  pictured: string;
  /** "Best 176 of 197 in 16:20", or "Not played here yet"; undefined when logged out. */
  best?: string;
}

/**
 * Fill the map's home tile (ADR 0044): it opens the start screen for the region chosen. A
 * game left in that region is pinned to it ("89 of 197"), and the tile opens its settings.
 */
function FillHomeTile({ tile, regions, pictured, best }: FillHomeTileProps) {
  const { state: auth } = useAuth();
  const player = auth.status === 'user' ? auth.user.username : undefined;
  const region = regions.length === 1 ? regions[0] : null;
  const waiting = waitingFill(player);
  const pinned = waiting && waiting.region === region ? waiting : undefined;
  const to = {
    pathname: `/games/${FILL_ID}`,
    search: fillSearchFor(pinned ?? { region, hard: false }),
  };
  return (
    <Link className={`home-tile tint-${tile.tint}`} to={to}>
      <RoughBorder seed={homeTiles.indexOf(tile)} />
      <TilePicture picture={tile.picture} choice={pictured} />
      <span className="home-tile-name">{tile.title}</span>
      {best !== undefined && <span className="home-tile-best note">{best}</span>}
      {pinned && (
        <span className="home-tile-pin figure">
          <span className="visually-hidden">Your map is waiting at </span>
          {pinned.found.length} of {pinned.total}
        </span>
      )}
    </Link>
  );
}

export default FillHomeTile;
