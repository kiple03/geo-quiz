import { Link } from 'react-router';
import { fillBestFor } from '../../data/fillResults';
import { fillScoreText, fillSearchFor, FILL_ID, FILL_TITLE } from '../../game/fill/fillSettings';
import { useWaitingFill } from '../../game/fill/useWaitingFill';
import { useFillBests } from '../../game/fill/useFillBests';
import { gameOf } from '../../game/games';
import RoughBorder from '../../ui/RoughBorder';
import type { HomeTileProps } from '../gameParts';
import TilePicture from './TilePicture';

const PICTURE = { kind: 'fill' } as const;

/**
 * Fill the map's home tile (ADR 0044): it opens the start screen for the region chosen. A
 * game left in that region is pinned to it ("89 of 197"), and the tile opens its settings.
 */
function FillHomeTile({ seed, regions, pictured }: HomeTileProps) {
  const region = regions.length === 1 ? regions[0] : null;
  // The best in normal mode for the region chosen, logged in only.
  const { bests } = useFillBests();
  const best = bests && fillBestFor(bests, region, false);
  // Not before it's known who plays: it may be someone else's.
  const waiting = useWaitingFill();
  // One of Norway or the US has no region either, but its own tile (ADR 0069).
  const pinned = waiting && !waiting.country && waiting.region === region ? waiting : undefined;
  const to = {
    pathname: `/games/${FILL_ID}`,
    search: fillSearchFor(pinned ?? { region, hard: false }),
  };
  return (
    <Link className={`home-tile tint-${gameOf('fill').tint}`} to={to}>
      <RoughBorder seed={seed} />
      <TilePicture picture={PICTURE} choice={pictured} />
      <span className="home-tile-name">{FILL_TITLE}</span>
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
