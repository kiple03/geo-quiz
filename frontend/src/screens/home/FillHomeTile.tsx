import { Link } from 'react-router';
import { useAuth } from '../../auth/authContext';
import { fillBestFor } from '../../data/fillResults';
import { fillScoreText, fillSearchFor, FILL_ID } from '../../game/fill/fillSettings';
import { waitingFill } from '../../game/fill/keptGame';
import { useFillBests } from '../../game/fill/useFillBests';
import { homeTiles, type FillTile } from '../../game/modes/tiles';
import RoughBorder from '../../ui/RoughBorder';
import TilePicture from './TilePicture';

interface FillHomeTileProps {
  tile: FillTile;
  /** The regions chosen in the book: one, or none for the whole world. */
  regions: readonly string[];
  /** The region the picture shows (its slug, or WORLD). */
  pictured: string;
}

/**
 * Fill the map's home tile (ADR 0044): it opens the start screen for the region chosen. A
 * game left in that region is pinned to it ("89 of 197"), and the tile opens its settings.
 */
function FillHomeTile({ tile, regions, pictured }: FillHomeTileProps) {
  const { state: auth } = useAuth();
  const player = auth.status === 'user' ? auth.user.username : undefined;
  const region = regions.length === 1 ? regions[0] : null;
  // The best in normal mode for the region chosen, logged in only.
  const { bests } = useFillBests();
  const best = bests && fillBestFor(bests, region, false);
  // Not before it's known who plays: it may be someone else's.
  const waiting = auth.status === 'loading' ? undefined : waitingFill(player);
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
      {bests !== null && (
        <span className="home-tile-best note">
          {best ? `Best ${fillScoreText(best.best)}` : 'Not played here yet'}
        </span>
      )}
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
