import { useId } from 'react';

/**
 * A piece of unknown land for each country still hidden (issue #138), all alike, so they say
 * nothing about which it is. List items, for the end of a list of flags.
 */
function UnknownLand({ count }: { count: number }) {
  const hatchId = `unknown${useId().replace(/[^\w-]/g, '')}`;
  return Array.from({ length: count }, (_, i) => (
    <li key={i} className="fill-unknown" aria-hidden="true">
      <svg viewBox="0 0 30 20">
        {i === 0 && (
          <defs>
            <pattern
              id={hatchId}
              width="3.4"
              height="3.4"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <path className="fill-unknown-hatch" d="M0 0V3.4" />
            </pattern>
          </defs>
        )}
        <rect
          className="fill-unknown-land"
          x="0.75"
          y="0.75"
          width="28.5"
          height="18.5"
          fill={`url(#${hatchId})`}
        />
        <ellipse className="fill-unknown-clear" cx="15" cy="10" rx="6.5" ry="7" />
        <text className="fill-unknown-mark" x="15" y="15" textAnchor="middle">
          ?
        </text>
      </svg>
    </li>
  ));
}

export default UnknownLand;
