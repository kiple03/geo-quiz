/**
 * A small globe on its stand, the sign of the player's discoveries (ADR 0058): on the header's
 * link and the home page's ribbon. Drawn in the text's colour; `--stand-land` colours its land.
 */
function GlobeOnStand({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <circle
        cx="9.4"
        cy="8"
        r="5.6"
        fill="var(--color-water)"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <path
        d="M5.6 4.4c2-.9 3.5-.6 4 .5s-.6 1.6.2 2.6 1.9.4 1.8 1.8-1.5 2.3-2.3 3.3c-1-.6-.7-2.3-1.7-3.2S4.5 8.5 4.2 7.3 4.6 5 5.6 4.4Z"
        fill="var(--stand-land, var(--color-ok))"
        stroke="currentColor"
        strokeWidth=".6"
      />
      <path
        d="M14 1.7a8 8 0 0 1-8.6 13M9.6 15.7v2M5.8 18.3h7.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default GlobeOnStand;
