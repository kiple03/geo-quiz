import { flagUrl } from '../../data/load';
import type { TilePicture as Picture } from '../../game/modes/tiles';

/** The dash-dot line atlases draw international borders with. */
const BORDER = '9 3 2 3';

/**
 * A home tile's small drawing (ADR 0018, Screens): a stretch of borders with a pin for
 * the map game, a capital's mark and name for Capitals, three flags for Flags.
 * Decoration: the tile's name says what the game is.
 */
function TilePicture({ picture }: { picture: Picture }) {
  if (picture.kind === 'flags') {
    return (
      <span className="tile-picture tile-flags" aria-hidden="true">
        {picture.ids.map((id) => (
          <img key={id} src={flagUrl(id)} alt="" />
        ))}
      </span>
    );
  }
  if (picture.kind === 'capital') {
    return (
      <svg className="tile-picture" viewBox="0 0 120 74" aria-hidden="true" focusable="false">
        <path
          d="M8 62c18-12 30-36 50-36s34 18 54 12"
          className="tile-picture-border"
          strokeDasharray={BORDER}
        />
        <circle cx="60" cy="27" r="8" className="tile-picture-ring" />
        <circle cx="60" cy="27" r="3.2" className="tile-picture-dot" />
        <text x="73" y="20" className="tile-picture-name">
          Riga
        </text>
      </svg>
    );
  }
  return (
    <svg
      className="tile-picture"
      viewBox="0 0 300 120"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M18 96c10-30 30-34 34-60 22-8 40 6 58 2s22-22 44-18 26 20 38 34 30-4 46 6 24 28 44 30"
        className="tile-picture-border"
        strokeDasharray={BORDER}
      />
      <path
        d="M118 40c8 18 2 34 12 52M186 30c-6 20 6 40-4 70"
        className="tile-picture-border tile-picture-inner"
        strokeDasharray={BORDER}
      />
      <circle cx="150" cy="62" r="14" className="tile-picture-ring" />
      <circle cx="150" cy="62" r="5" className="tile-picture-dot" />
    </svg>
  );
}

export default TilePicture;
