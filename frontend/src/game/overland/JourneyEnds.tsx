import { FlagImage } from '../../flags/CountryFlag';

interface JourneyEndsProps {
  from: string;
  to: string;
  nameOf: (id: string) => string;
  /** "Start" and "Goal" over the names, while playing. */
  labelled?: boolean;
}

/** The two countries of a journey, with their flags and an arrow between them. */
function JourneyEnds({ from, to, nameOf, labelled = false }: JourneyEndsProps) {
  return (
    <p className={`overland-ends${labelled ? ' overland-ends--labelled' : ''}`}>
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
