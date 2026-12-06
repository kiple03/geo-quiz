import { screen } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

/** The player's name in the header, the button that opens the account menu. */
export function findAccountMenuButton(username = 'Ann') {
  return screen.findByRole('button', { name: `${username}, account menu` });
}

/** Opens the menu under the player's name in the header (if it isn't open yet). */
export async function openAccountMenu(user: UserEvent, username = 'Ann') {
  const button = await findAccountMenuButton(username);
  if (button.getAttribute('aria-expanded') !== 'true') await user.click(button);
  return button;
}

/** Logs out with the header's menu, as a player would. */
export async function logOutFromHeader(user: UserEvent, username = 'Ann') {
  await openAccountMenu(user, username);
  await user.click(screen.getByRole('button', { name: 'Log out' }));
}
