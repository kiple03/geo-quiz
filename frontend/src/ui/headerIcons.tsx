import type { ReactNode } from 'react';

/*
 * The header's drawn icons (ADR 0061) that no other part of the site has. Decoration only:
 * each has its word beside or under it.
 */

interface IconProps {
  className?: string;
}

function Icon({ className, width = 24, children }: IconProps & IconShape) {
  return (
    <svg
      className={className}
      viewBox={`0 0 ${width} 24`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

interface IconShape {
  /** The width of its 24 high box. */
  width?: number;
  children: ReactNode;
}

/** Leaderboard: three hills, as above a board's table, with a flag on the highest. */
export function HillsIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path
        d="M1.2 21c2.3-1.5 3-7 5.1-7 1.5 0 2.2 3 3.7 7ZM14 21c1.3-3.5 2-5.5 3.8-5.5 2.2 0 2.7 4 5 5.5Z"
        fill="var(--tint-ochre)"
      />
      <path d="M4.8 21c3.8-1.5 4.2-10.5 7.2-10.5s3.4 9 7.2 10.5Z" fill="var(--color-ok)" />
      <path d="M12 10.5V2" />
      <path
        d="m12 2 6.5 2.3L12 6.6Z"
        fill="var(--color-red)"
        stroke="var(--color-red)"
        strokeWidth=".8"
      />
    </Icon>
  );
}

/** Log in: an island not yet surveyed, where a logged-in player has their own. */
export function UnknownIslandIcon({ className }: IconProps) {
  return (
    <Icon className={className} width={30}>
      <path
        d="M3 13c-1-4 2-7 6-7 2.5 0 3-2 6-2s4 2 7 2 6 3 5 7-3 3-4 5-4 3-7 2-3-1-6 0-6-3-7-7Z"
        strokeDasharray=".1 2.9"
        strokeWidth="1.9"
      />
    </Icon>
  );
}

/** Account: a card with a face and two lines. */
export function AccountIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M3 5h18v14H3Z" fill="var(--color-sheet)" />
      <circle cx="8.5" cy="10.5" r="2" />
      <path d="M5.5 16c.5-3 5.5-3 6 0M14.5 10h4M14.5 14h4" />
    </Icon>
  );
}

/** Statistics: a height profile, green low land and a brown peak. */
export function ProfileIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M3 20v-5l4.5-3.5 4 3 5-9.5 4.5 7V20Z" fill="var(--tint-sage)" stroke="none" />
      <path d="m12.9 12 3.6-7 4.5 7Z" fill="var(--tint-amber)" stroke="none" />
      <path d="m3 15 4.5-3.500 4 3 5-9.5 4.5 7M3 20h18" />
    </Icon>
  );
}

/** Log out: an arrow out of a door. */
export function LogOutIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M13 3.5H4.5v17H13M10 12h11M17 8l4 4-4 4" />
    </Icon>
  );
}
