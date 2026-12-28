import type { ReactNode } from 'react';
import type { Outline } from '../../data/outlines';
import './OutlineSheet.css';

/** The empty room round a shape, in its own units; a scattered one's line is thicker. */
const ROOM = 26;
const SCATTERED_ROOM = 30;

interface OutlineShapeProps {
  outline: Outline;
  className?: string;
  /** Solid ink unless a pattern is given, whose `defs` are the children. */
  fill?: string;
  children?: ReactNode;
}

/**
 * A country's shape in solid ink (ADR 0076). Only its form: no scale, so nothing tells a large
 * country from a small one. Decoration: what it is, is said beside it.
 */
export function OutlineShape({
  outline,
  className = '',
  fill = 'currentcolor',
  children,
}: OutlineShapeProps) {
  const { width, height, d, scattered } = outline;
  const room = scattered ? SCATTERED_ROOM : ROOM;
  return (
    <svg
      className={`outline-shape${scattered ? ' outline-shape--scattered' : ''} ${className}`}
      viewBox={`${-room} ${-room} ${width + 2 * room} ${height + 2 * room}`}
      aria-hidden="true"
      focusable="false"
    >
      {children}
      <path d={d} fill={fill} />
    </svg>
  );
}

/** The shape on a sheet of paper, as large as the room it is given. */
function OutlineSheet({ outline, label }: { outline: Outline | undefined; label?: string }) {
  return (
    <span className="outline-sheet" role={label ? 'img' : undefined} aria-label={label}>
      {outline && <OutlineShape outline={outline} />}
    </span>
  );
}

export default OutlineSheet;
