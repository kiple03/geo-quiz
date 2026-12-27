import { useEffect, useRef } from 'react';

interface FoundNamesProps {
  /** The places found, in the order they were. */
  found: readonly string[];
  nameOf: (id: string) => string | undefined;
  /** "counties" or "states". */
  what: string;
}

/** The counties or states found, by name, the newest first (ADR 0069). */
function FoundNames({ found, nameOf, what }: FoundNamesProps) {
  // Where the list scrolls (a laptop), a new name is at its top.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [found.length]);
  return (
    <div ref={ref} className="fill-flags fill-flags--region">
      <h2 className="fill-flags-head">
        Found <span className="fill-flags-count">{found.length}</span>
      </h2>
      {found.length === 0 && <p className="fill-flags-none note">None yet</p>}
      <ul
        className="fill-found-names"
        aria-label={`${what[0].toUpperCase()}${what.slice(1)} found`}
      >
        {found.toReversed().map((id) => (
          <li key={id}>{nameOf(id)}</li>
        ))}
      </ul>
    </div>
  );
}

export default FoundNames;
