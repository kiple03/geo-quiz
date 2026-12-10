import {
  defaultRoundConfig,
  isAnswerMethod,
  type AnswerMethod,
  type RoundConfig,
} from './engine/types';
import { findGameMode } from './modes/registry';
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
 * the mode's default answer method).
 */
export function roundConfigFromSearch(modeId: string, params: URLSearchParams): RoundConfig {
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
  return findGameMode(modeId)?.answerMethods[0] ?? 'pick';
}

/** How an answer method reads on a chip or in a title. */
export const ANSWER_METHOD_LABELS: Readonly<Record<AnswerMethod, string>> = {
  click: 'Clicking the map',
  pick: 'Picking from four',
  type: 'Typing',
};

/**
 * The leaderboard for a round of `modeId` answered by `answerMethod` on `regions`, with
 * or without territories (ADRs 0014, 0022, 0027), e.g.
 * `/leaderboard/capital?region=europe&answer=type`. Undefined for several regions: such
 * rounds are on no board.
 */
export function leaderboardLink(
  modeId: string,
  answerMethod: AnswerMethod,
  regions: readonly string[],
  territories: boolean,
): { pathname: string; search: string } | undefined {
  if (regions.length > 1) return undefined;
  return {
    pathname: `/leaderboard/${modeId}`,
    search: roundSearchFor({ modeId, answerMethod, regions, territories }),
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
