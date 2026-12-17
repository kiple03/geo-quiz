import { useId, useState, type ReactNode } from 'react';
import Glide from '../../ui/Glide';
import './FilterSlip.css';

interface FilterSlipProps {
  /** The board's game, lettered on the slip. */
  title: string;
  /** The rest of the choice, e.g. "Typing · Europe". */
  details: string;
  /** The choices, shown while the slip is open. */
  children: ReactNode;
}

/**
 * The leaderboard's choices on a phone (issue #103, ADR 0040): a folded slip of paper that
 * names the board shown, and unfolds to its choices. It stays open while the player
 * chooses, since a board is often several choices away.
 */
function FilterSlip({ title, details, children }: FilterSlipProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="filter-slip">
      <button
        type="button"
        className="filter-slip-button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        <span className="filter-slip-title">{title}</span>
        <span className="filter-slip-details note">{details}</span>
        <span className="filter-slip-action">{open ? 'Done' : 'Change'}</span>
      </button>
      <Glide>
        {open && (
          <div id={id} className="filter-slip-choices">
            {children}
          </div>
        )}
      </Glide>
    </div>
  );
}

export default FilterSlip;
