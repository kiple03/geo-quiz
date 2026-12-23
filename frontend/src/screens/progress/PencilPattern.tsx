/** The pencil hatching of a spotted country, in SVG (ADR 0057); `scale` user units a px. */
function PencilPattern({ id, scale = 1 }: { id: string; scale?: number }) {
  return (
    <pattern
      id={id}
      width="14"
      height="14"
      patternUnits="userSpaceOnUse"
      patternTransform={`scale(${scale}) rotate(-38)`}
    >
      <path
        className="found-pencil"
        d="M-1 1.2Q6 .4 15 1.4M-1 4.9Q8 5.5 15 4.6M-1 8.3Q5 7.7 15 8.6M-1 11.9Q8 12.4 15 11.6"
      />
    </pattern>
  );
}

export default PencilPattern;
