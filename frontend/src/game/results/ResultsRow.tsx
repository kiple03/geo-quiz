import { useRef, type CSSProperties, type ReactNode } from 'react';
import { pointsAt } from './pointsAt';

interface ResultsRowProps {
  index: number;
  correct: boolean;
  /** Before the text: a flag, mostly. */
  picture: ReactNode;
  /** What was asked, and what was answered. */
  children: ReactNode;
  /** A figure before the mark, e.g. how far off. */
  figure?: ReactNode;
  active: boolean;
  selected: boolean;
  onActive: (index: number | null) => void;
  onSelect: (index: number) => void;
}

/**
 * A row in a finished round's log: its number (as on the map), what was asked, and whether it
 * was right. Pointing at it or tabbing to it picks it out on the map; a click, or Enter or
 * Space, selects it, so it stays picked out until it is clicked again.
 */
function ResultsRow({
  index,
  correct,
  picture,
  children,
  figure,
  active,
  selected,
  onActive,
  onSelect,
}: ResultsRowProps) {
  const pressed = useRef(false);
  return (
    <li
      className={`results-row results-row--${correct ? 'right' : 'wrong'}${active ? ' results-row--on' : ''}`}
      // Focusable, so keyboard players can pick it out too.
      tabIndex={0}
      style={{ '--i': index } as CSSProperties}
      aria-current={selected || undefined}
      onPointerEnter={(e) => pointsAt(e) && onActive(index)}
      onPointerLeave={() => onActive(null)}
      // Not the focus a click or tap gives: the click selects, and a second one undoes it.
      onMouseDown={() => (pressed.current = true)}
      onFocus={() => {
        if (!pressed.current) onActive(index);
        pressed.current = false;
      }}
      onBlur={() => {
        pressed.current = false; // a press that never became a click, e.g. a right-click
        onActive(null);
      }}
      onClick={() => {
        pressed.current = false; // no focus came: the row had it already
        onSelect(index);
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault(); // Space would scroll the page
        if (!e.repeat) onSelect(index);
      }}
    >
      <span className="results-row-number">{index + 1}</span>
      <span className="results-row-flag">{picture}</span>
      <span className="results-row-question">{children}</span>
      {figure}
      <span className="results-row-mark" aria-hidden="true">
        {correct ? '✓' : '✗'}
      </span>
      <span className="visually-hidden">{correct ? ', right' : ', wrong'}</span>
    </li>
  );
}

export default ResultsRow;
