import { useId } from 'react';

const CURL = 'M0 0H-46C-62 0-66-15-54-18C-45-20-42-9-50-8M-10 5H-62C-84 5-90-14-76-22';

/** "A to Z" as on an old map's title: shaded letters between two curls. The heading says it. */
function EngravedTitle() {
  const id = `engraved-${useId().replace(/[^\w-]/g, '')}`;
  const letters = (x: number, y: number) => (
    <>
      <text x={x} y={y}>
        A
      </text>
      <text x={x + 116} y={y}>
        Z
      </text>
    </>
  );
  return (
    <svg className="engraved-title" viewBox="0 0 340 74" aria-hidden="true" focusable="false">
      <defs>
        <pattern id={id} width="3" height="3" patternUnits="userSpaceOnUse">
          <path className="engraved-title-shade" d="M0 1H3" />
        </pattern>
      </defs>
      <g className="engraved-title-letters">
        <g className="engraved-title-shadow">{letters(114, 64)}</g>
        <g className="engraved-title-face">{letters(110, 61)}</g>
        <g fill={`url(#${id})`}>{letters(110, 61)}</g>
      </g>
      <text className="engraved-title-to" x="169" y="50">
        to
      </text>
      <g className="engraved-title-curls">
        <path transform="translate(66 42) scale(.72)" d={CURL} />
        <path transform="translate(272 42) scale(-.72 .72)" d={CURL} />
      </g>
    </svg>
  );
}

export default EngravedTitle;
