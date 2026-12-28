import { countryName, requireDataset, type GameData } from '../../data/load';
import { hasOutline } from '../../data/outlines';
import { tileSample } from '../../screens/home/tileSamples';
import { buildChoiceQuestions, isTargetAnswer } from '../choice/choices';
import type { GameMode, GameModeInfo } from '../modes/types';
import { findRegionByName } from '../regions';
import OutlineThumb from './OutlineThumb';

const outlinePool = (data: GameData) => data.countries.filter(({ id }) => hasOutline(id));

type OutlineModeSettings = GameModeInfo & Pick<GameMode, 'matchTyped' | 'Play'>;

/** An outline mode (ADR 0076): everything but its texts and `Play` is shared. */
export const outlineMode = (settings: OutlineModeSettings): GameMode => ({
  ...settings,
  datasets: ['outlines'],
  offGlobe: true,
  questionPool: outlinePool,
  // The home tile's country (of several regions the first one's, as it has to be in one), and never a few dots as an option: the clearest of the shapes.
  example: (data, regions) => {
    const region = regions.length > 0 ? findRegionByName(regions[0]) : undefined;
    const outlines = requireDataset(data, 'outlines');
    return {
      asked: tileSample(region?.slug ?? null).outline,
      from: data.countries.filter(({ id }) => !outlines.get(id)?.scattered),
    };
  },
  // The wrong options are nearby countries of any size: the shape doesn't tell how large it is.
  buildQuestions: (pool, config, data, rng) =>
    buildChoiceQuestions(pool, config, rng, {
      candidates: outlinePool(data),
      labelOf: (country) => country.name,
    }),
  isCorrect: isTargetAnswer,
  describeQuestion: (question, data) => countryName(data, question.targetId),
  describeAnswer: (answer, data) => countryName(data, answer),
  LogPicture: OutlineThumb,
});
