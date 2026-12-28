import {
  areaOfMode,
  areaRoundConfig,
  areaSearchFor,
  areaSettingsFromSearch,
  AREAS_ID,
} from './areas/areaGames';
import {
  defaultRoundConfig,
  isAnswerMethod,
  type AnswerMethod,
  type RoundConfig,
} from './engine/types';
import type { RoundsGame } from './games';
import { findGameMode } from './modes/registry';
import type { GameModeInfo } from './modes/types';
import { findRegionByName, findRegionBySlug, REGIONS } from './regions';

/**
 * Round settings in the URL (ADR 0006), so a round can be linked, e.g.
 * `/play/map-click?region=europe&answer=type&territories=on`. Only settings that differ from the
 * defaults are written. New settings (question count, ...) are read and written here.
 */

const REGION_PARAM = 'region';
const ANSWER_PARAM = 'answer';
/** `territories=on` asks about territories too (ADR 0027); left out for the default. */
const TERRITORIES_PARAM = 'territories';
const ON = 'on';

/**
 * The config for a round of `modeId`: the defaults, with whatever the URL sets. Bad
 * values are ignored, so a broken link still starts a round (on the whole world, with
 * the mode's default answer method). "States and counties" has settings of its own (ADR 0069):
 * the round its URL asks for, or none's (its other game, Fill the map).
 */
export function roundConfigFromSearch(modeId: string, params: URLSearchParams): RoundConfig {
  if (modeId === AREAS_ID) {
    const { country, game } = areaSettingsFromSearch(params);
    return game === 'find' ? areaRoundConfig(country) : defaultRoundConfig(modeId, 'click');
  }
  const config = defaultRoundConfig(modeId, defaultAnswerMethod(modeId));
  const chosen = new Set(
    params.getAll(REGION_PARAM).flatMap((slug) => findRegionBySlug(slug)?.name ?? []),
  );
  // In menu order, so `?region=asia&region=africa` is the same round as the reverse.
  const regions = REGIONS.map((region) => region.name).filter((name) => chosen.has(name));
  const answer = params.get(ANSWER_PARAM)?.trim().toLowerCase();
  // Only a method the mode offers (ADR 0022): `?answer=type` on "Pick the flag" picks.
  const offered = isAnswerMethod(answer) && findGameMode(modeId)?.answerMethods.includes(answer);
  return {
    ...config,
    regions,
    answerMethod: offered ? answer : config.answerMethod,
    territories: params.get(TERRITORIES_PARAM)?.trim().toLowerCase() === ON,
  };
}

/**
 * A mode's default answer method (ADR 0022), the first it offers. An unknown mode (no
 * round is played) gets picking.
 */
export function defaultAnswerMethod(modeId: string): AnswerMethod {
  if (areaOfMode(modeId)) return 'click';
  return findGameMode(modeId)?.answerMethods[0] ?? 'pick';
}

/** The game's part of a round's address, `/play/<id>`: its mode's id, for most. */
export const gameIdOf = (modeId: string): string => (areaOfMode(modeId) ? AREAS_ID : modeId);

/** How an answer method reads on a chip or in a title. */
export const ANSWER_METHOD_LABELS: Readonly<Record<AnswerMethod, string>> = {
  click: 'Clicking the map',
  pick: 'Picking from four',
  type: 'Typing',
};

/** The answer methods of a mode that have leaderboards (ADR 0076). */
export const rankedMethods = ({ ranked, answerMethods }: GameModeInfo): readonly AnswerMethod[] =>
  ranked ?? answerMethods;

/** The title of the one question of a game that has leaderboards; undefined if all of them have. */
export function rankedTitle({ modes }: Pick<RoundsGame, 'modes'>): string | undefined {
  const ranked = modes.filter((mode) => rankedMethods(mode).length > 0);
  return ranked.length < modes.length ? ranked[0]?.title : undefined;
}

/** Whether rounds of a mode answered like this can be on a leaderboard; not for an unknown mode. */
export function isRanked(modeId: string, answerMethod: AnswerMethod): boolean {
  const mode = findGameMode(modeId);
  return mode !== undefined && rankedMethods(mode).includes(answerMethod);
}

/**
 * The leaderboard for a round of `modeId` answered by `answerMethod` on `regions` (ADRs
 * 0014, 0022), e.g. `/leaderboard/capital?region=europe&answer=type`. Undefined for
 * several regions, with territories (ADR 0046) or a way to play without boards (ADR 0076).
 */
export function leaderboardLink(
  modeId: string,
  answerMethod: AnswerMethod,
  regions: readonly string[],
  territories = false,
): { pathname: string; search: string } | undefined {
  if (regions.length > 1 || territories || !isRanked(modeId, answerMethod)) return undefined;
  return {
    pathname: `/leaderboard/${modeId}`,
    search: roundSearchFor({ modeId, answerMethod, regions }),
  };
}

/**
 * The settings `roundSearchFor` writes: the regions, the territories setting when given,
 * and the answer method of a mode. Without `modeId` (e.g. the menu, which is no mode's)
 * the method is left out.
 */
export type SearchSettings = Pick<RoundConfig, 'regions'> &
  Partial<Pick<RoundConfig, 'modeId' | 'answerMethod' | 'territories'>>;

/** The search params that give `settings` (without "?"); empty for the defaults. */
export function roundSearchFor(settings: SearchSettings): string {
  const country = areaOfMode(settings.modeId);
  if (country) return areaSearchFor({ country, game: 'find' });
  const params = new URLSearchParams();
  for (const name of settings.regions) {
    const region = findRegionByName(name);
    if (region) params.append(REGION_PARAM, region.slug);
  }
  const { modeId, answerMethod } = settings;
  if (modeId && answerMethod && answerMethod !== defaultAnswerMethod(modeId)) {
    params.set(ANSWER_PARAM, answerMethod);
  }
  if (settings.territories) params.set(TERRITORIES_PARAM, ON);
  return params.toString();
}
