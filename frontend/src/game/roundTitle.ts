import type { RoundConfig } from './engine/types';
import type { GameMode } from './modes/types';
import { regionsLabel } from './regions';
import { defaultAnswerMethod } from './settings';

/**
 * How a round is named on the game page's heading and in titles (ADR 0031): the game,
 * its regions (none for the whole world) and "typing" when that isn't the game's own
 * answer method: ["Find the country", "Europe", "typing"].
 */
export function roundTitleParts(
  mode: Pick<GameMode, 'id' | 'title'>,
  config: Pick<RoundConfig, 'answerMethod' | 'regions'>,
): string[] {
  const parts = [mode.title];
  const region = regionsLabel(config.regions);
  if (region) parts.push(region);
  if (config.answerMethod === 'type' && defaultAnswerMethod(mode.id) !== 'type') {
    parts.push('typing');
  }
  return parts;
}
