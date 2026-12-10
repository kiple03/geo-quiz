import type { AnswerMethod } from '../../game/engine/types';
import { regionsLabel } from '../../game/regions';

/** "by clicking": how a round was answered, after its game or region. */
export const BY_METHOD: Readonly<Record<AnswerMethod, string>> = {
  click: 'by clicking',
  pick: 'by picking',
  type: 'by typing',
};

/** Where a round was played: "Europe", "Whole world, with territories" (ADR 0027). */
export const regionsText = (regions: readonly string[], territories = false) =>
  `${regionsLabel(regions) ?? 'Whole world'}${territories ? ', with territories' : ''}`;

/** Router state from a game's page back to My scores: its line gets the focus back. */
export interface BackFromGame {
  scoresGame: string;
}

export const scoresBackState = (modeId: string): BackFromGame => ({ scoresGame: modeId });
