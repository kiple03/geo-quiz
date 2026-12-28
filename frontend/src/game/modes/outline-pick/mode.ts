import { outlineMode } from '../../outline/outlineMode';
import OutlinePickPlay from './OutlinePickPlay';

/** A country is named, the player picks its outline from four (ADR 0076). */
export const outlinePickMode = outlineMode({
  id: 'outline-pick',
  title: 'Pick the outline',
  answerMethods: ['pick'],
  ranked: [],
  descriptions: { pick: 'A country is named. Pick its outline from four.' },
  Play: OutlinePickPlay,
});
