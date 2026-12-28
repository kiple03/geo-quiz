const POINTS = [45, 135, 225, 315, 0, 90, 180, 270];

/** An old map's compass rose, in the place after the last letter. */
const CompassRose = () => (
  <svg viewBox="-50 -50 100 100" stroke="currentColor" focusable="false">
    <circle r="30" fill="none" strokeWidth="1.2" />
    <circle r="26" fill="none" strokeWidth="0.7" />
    {POINTS.map((degrees, i) => (
      <g key={degrees} transform={`rotate(${degrees}) scale(${i < 4 ? 0.62 : 1})`}>
        <path d="M0 -44L7 -7L0 0Z" fill="currentColor" stroke="none" />
        <path d="M0 -44L-7 -7L0 0Z" fill="var(--page)" />
      </g>
    ))}
  </svg>
);

export default CompassRose;
