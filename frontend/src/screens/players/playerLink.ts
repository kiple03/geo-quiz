/** A player's page (ADR 0060). The player's own leads on to Discoveries (`PlayerScreen`). */
export const playerLink = (username: string) => `/players/${encodeURIComponent(username)}`;
