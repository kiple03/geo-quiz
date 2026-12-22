import FlagBoard, { FoundFlag, type FlagBoardProps } from './FlagBoard';
import UnknownLand from './UnknownLand';

interface FlagPanelProps extends FlagBoardProps {
  /** The countries found, in the order they were. */
  found: readonly string[];
  total: number;
}

/**
 * A region game's countries (issue #138): the flags of those found, the newest first, and a
 * piece of unknown land for each one still hidden.
 */
function FlagPanel({ found, total, nameOf, onPoint }: FlagPanelProps) {
  const hidden = total - found.length;
  return (
    <FlagBoard className="fill-flags--region" nameOf={nameOf} onPoint={onPoint}>
      <h2 className="fill-flags-head">
        Found <span className="fill-flags-count">{found.length}</span>
      </h2>
      {found.length === 0 && <p className="fill-flags-none note">None yet</p>}
      <ul className="fill-flags-row" aria-label="Countries found">
        {found.toReversed().map((id) => (
          <FoundFlag key={id} id={id} name={nameOf(id)} />
        ))}
      </ul>
      <h2 className="fill-flags-head">
        Still hidden <span className="fill-flags-count">{hidden}</span>
      </h2>
      <ul className="fill-flags-row" aria-hidden="true">
        <UnknownLand count={hidden} />
      </ul>
    </FlagBoard>
  );
}

export default FlagPanel;
