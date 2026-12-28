import { useState } from 'react';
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
