import { useEffect, useEffectEvent, useState } from 'react';
import { useAuth } from '../auth/authContext';
import { hasLoggedOut } from '../auth/loggedOut';

/**
 * Whose round is on screen: whoever was last logged in while it was, or `known`, who left it. It
 * stays theirs when their login ends (ADR 0029).
 */
export function useOwner(known: string | undefined): string | undefined {
  const { state } = useAuth();
  const username = state.status === 'user' ? state.user.username : undefined;
  const [owner, setOwner] = useState(username ?? known);
  if (username !== undefined && username !== owner) setOwner(username);
  return username ?? owner;
}

/** Whether `owner` pressed Log out: their unfinished round leaves the screen (ADR 0079). */
export function useOwnerLeft(owner: string | undefined): boolean {
  const { state } = useAuth();
  return state.status !== 'user' && owner !== undefined && hasLoggedOut(owner);
}

/**
 * Whose round it is, in a game that keeps a round of its own, also while the server can't say who
 * plays (ADR 0029). `known`: who left it. The session may answer late and name someone else:
 * then it is `notTheirs`, and `onNotTheirs` is called, as they need a new one.
 */
export function useRoundOwner(
  known: string | undefined,
  player: string | undefined,
  onNotTheirs: () => void,
): { owner: string | undefined; notTheirs: boolean } {
  const [owner, setOwner] = useState(known ?? player);
  if (owner === undefined && player !== undefined) setOwner(player);
  const notTheirs =
    owner !== undefined && player !== undefined && owner.toLowerCase() !== player.toLowerCase();
  const leaveToOwner = useEffectEvent(onNotTheirs);
  useEffect(() => {
    if (notTheirs) leaveToOwner();
  }, [notTheirs]);
  return { owner, notTheirs };
}
