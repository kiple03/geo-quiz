import { useLayoutEffect, useRef } from 'react';
import { FlagImage } from '../../flags/CountryFlag';

/** The smallest the names get to fit on one line; longer ones break within themselves. */
const LEAST = 0.72;

interface JourneyEndsProps {
  from: string;
  to: string;
  nameOf: (id: string) => string;
  /** "Start" and "Goal" over the names, while playing. */
  labelled?: boolean;
}

/** The two countries of a journey, with their flags and an arrow between them. */
function JourneyEnds({ from, to, nameOf, labelled = false }: JourneyEndsProps) {
  const ref = useRef<HTMLParagraphElement>(null);

  // On one line, smaller if they must be. Not in the results, where they may take two.
  useLayoutEffect(() => {
    const line = ref.current;
    if (!line || !labelled) return;
    let width = -1;
    const fit = () => {
      width = line.clientWidth;
      line.style.setProperty('--fit', '1');
      line.toggleAttribute('data-breaks', false);
      const fits = width / line.scrollWidth;
      if (fits >= 1 || !fits) return;
      line.style.setProperty('--fit', String(Math.max(LEAST, fits * 0.99)));
      line.toggleAttribute('data-breaks', fits < LEAST);
    };
    fit();
    // The names get wider once their font is there.
    let isGone = false;
    void document.fonts?.ready.then(() => !isGone && fit());
    if (typeof ResizeObserver !== 'function') return () => void (isGone = true);
    const observer = new ResizeObserver(() => line.clientWidth !== width && fit());
    observer.observe(line);
    return () => {
      isGone = true;
      observer.disconnect();
    };
  }, [labelled, from, to]);

  return (
    <p ref={ref} className={`overland-ends${labelled ? ' overland-ends--labelled' : ''}`}>
      <span>
        {labelled && <small>Start </small>}
        <FlagImage id={from} />
        <b>{nameOf(from)}</b>
      </span>
      <svg viewBox="0 0 34 12" role="img" aria-label="to">
        <path d="M1 6H28" strokeDasharray="5 3.5" />
        <path d="M26 1.5L32 6L26 10.5" />
      </svg>
      <span>
        {labelled && <small className="overland-goal-word">Goal </small>}
        <FlagImage id={to} />
        <b>{nameOf(to)}</b>
      </span>
    </p>
  );
}

export default JourneyEnds;
