import type { ComponentType } from 'react';
import type { To } from 'react-router';
import type { OwnResultsApis } from '../data/ownResultsApis';
import type { OwnGameId } from '../game/games';
import { FILL_ID, fillBoardLink } from '../game/fill/fillSettings';
import AreasHomeTile from './home/AreasHomeTile';
import CitiesHomeTile from './home/CitiesHomeTile';
import FillHomeTile from './home/FillHomeTile';
import LettersHomeTile from './home/LettersHomeTile';
import OverlandHomeTile from './home/OverlandHomeTile';
import AreasCard from './leaderboard/AreasCard';
import type { CardBoard } from './leaderboard/boardsLinks';
import { cardOf } from './leaderboard/fillBoardShape';
import AreasLine from './scores/AreasLine';
import CitiesLine from './scores/CitiesLine';
import FillLine from './scores/FillLine';
import LettersLine from './scores/LettersLine';
import OverlandLine from './scores/OverlandLine';

/**
 * What a game of its own shows on the pages that all games share (ADR 0074). A game of rounds
 * needs none of it: the pages draw it from its entry in `game/games.ts`. Not the game's own
 * screens, which are in `app/gameScreens.ts`: a page that reads this shouldn't load them.
 */
export interface GameParts {
  HomeTile: ComponentType<HomeTileProps>;
  /** Its row on My scores (`scores/GameLine`), which loads its own best. */
  ScoresLine: ComponentType;
  /** Its card on the leaderboards' first page; left out by an unranked game. */
  board?: BoardOnCard | { Card: ComponentType<OwnCardProps> };
}

export interface HomeTileProps {
  /** For the hand-drawn border: the game's place on the page. */
  seed: number;
  /** The regions chosen in the book: one, or none for the whole world. */
  regions: readonly string[];
  /** The region the picture shows (its slug, or WORLD). */
  pictured: string;
}

/** A board shown on the ordinary card, loaded with the other games'; its 1st is on the mountain. */
interface BoardOnCard {
  load(apis: OwnResultsApis, username: string | null): Promise<CardBoard>;
  /** The whole board. */
  to: To;
  /** The game's start screen. */
  play: To;
}

/** For a card that loads its own board, e.g. as it has a choice of its own. */
export interface OwnCardProps {
  username: string | null;
  /** Whether the session isn't known yet. */
  waiting: boolean;
}

const FILL_WORLD = { region: null, hard: false };

export const gameParts: Readonly<Record<OwnGameId, GameParts>> = {
  fill: {
    HomeTile: FillHomeTile,
    ScoresLine: FillLine,
    board: {
      load: async ({ fill }, username) => cardOf(await fill.board(FILL_WORLD), username),
      to: fillBoardLink(FILL_WORLD),
      play: `/games/${FILL_ID}`,
    },
  },
  areas: { HomeTile: AreasHomeTile, ScoresLine: AreasLine, board: { Card: AreasCard } },
  letters: { HomeTile: LettersHomeTile, ScoresLine: LettersLine },
  cities: { HomeTile: CitiesHomeTile, ScoresLine: CitiesLine },
  overland: { HomeTile: OverlandHomeTile, ScoresLine: OverlandLine },
};
