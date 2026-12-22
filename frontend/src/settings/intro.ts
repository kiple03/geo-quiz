import { storedChoice } from './storedChoice';

/**
 * Whether this browser has shown the home page's intro (ADR 0051), which shows by itself
 * only once. Kept like a setting (`storedChoice`), but not one the player chooses.
 */
const intro = storedChoice('geoquiz.intro', ['new', 'seen'], 'new');

export const introSeen = () => intro.read() === 'seen';

export const markIntroSeen = () => intro.save('seen');
