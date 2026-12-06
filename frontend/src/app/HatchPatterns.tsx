/** The ids of the hatch patterns, for `fill: url(#...)` in any SVG on the page. */
export const HATCH_OK = 'hatch-ok';
export const HATCH_WRONG = 'hatch-wrong';

/**
 * Hatching for SVG (ADR 0018): green for right, red for wrong, so a map never says
 * right or wrong by colour alone. Rendered once by the app shell; CSS uses them with
 * `fill: url(#hatch-ok)`. The colours come from the tokens (classes in AppShell.css).
 */
function HatchPatterns() {
  return (
    <svg className="hatch-patterns" aria-hidden="true" focusable="false" width="0" height="0">
      <defs>
        <pattern
          id={HATCH_OK}
          patternUnits="userSpaceOnUse"
          width="5"
          height="5"
          patternTransform="rotate(45)"
        >
          <rect className="hatch-ground hatch-ground--ok" width="5" height="5" />
          <rect className="hatch-line hatch-line--ok" width="1.6" height="5" />
        </pattern>
        <pattern
          id={HATCH_WRONG}
          patternUnits="userSpaceOnUse"
          width="5"
          height="5"
          patternTransform="rotate(45)"
        >
          <rect className="hatch-ground hatch-ground--wrong" width="5" height="5" />
          <rect className="hatch-line hatch-line--wrong" width="1.6" height="5" />
        </pattern>
      </defs>
    </svg>
  );
}

export default HatchPatterns;
