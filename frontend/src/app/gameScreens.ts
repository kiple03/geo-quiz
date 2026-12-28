import type { ComponentType } from 'react';
import AreasScreen from '../game/areas/AreasScreen';
import AreasStartScreen from '../game/areas/AreasStartScreen';
import FillScreen from '../game/fill/FillScreen';
import FillStartScreen from '../game/fill/FillStartScreen';
import type { OwnGameId } from '../game/games';
import CollectionScreen from '../game/letters/CollectionScreen';
import LetterScreen from '../game/letters/LetterScreen';
import AreasLeaderboard from '../screens/leaderboard/AreasLeaderboard';
import FillLeaderboard from '../screens/leaderboard/FillLeaderboard';
import AreasScoresScreen from '../screens/scores/AreasScoresScreen';
import FillScoresScreen from '../screens/scores/FillScoresScreen';

/** The screens of a game of its own, at `/games/…`, `/play/…`, `/scores/…` and `/leaderboard/…`. */
interface GameScreens {
  Start: ComponentType;
  Play: ComponentType;
  /** Left out by a collection (ADR 0077), as is its leaderboard. */
  Scores?: ComponentType;
  Leaderboard?: ComponentType;
}

/** The games of their own (ADR 0074); a game of rounds is played on the screens they share. */
export const gameScreens: Readonly<Record<OwnGameId, GameScreens>> = {
  fill: {
    Start: FillStartScreen,
    Play: FillScreen,
    Scores: FillScoresScreen,
    Leaderboard: FillLeaderboard,
  },
  areas: {
    Start: AreasStartScreen,
    Play: AreasScreen,
    Scores: AreasScoresScreen,
    Leaderboard: AreasLeaderboard,
  },
  letters: { Start: CollectionScreen, Play: LetterScreen },
};
