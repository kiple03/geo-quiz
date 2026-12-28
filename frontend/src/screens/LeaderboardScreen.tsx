import { useCallback, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { useAuth } from '../auth/authContext';
import { useLeaderboardsApi } from '../data/leaderboardsContext';
import type { AnswerMethod } from '../game/engine/types';
import { findGameMode } from '../game/modes/registry';
import { roundsGameOf, type RoundsGame } from '../game/games';
import type { GameMode } from '../game/modes/types';
import { roundTitleParts } from '../game/roundTitle';
import {
  ANSWER_METHOD_LABELS,
  defaultAnswerMethod,
  leaderboardLink,
  rankedMethods,
  rankedTitle,
  roundConfigFromSearch,
  roundSearchFor,
} from '../game/settings';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';
import type { DrawnChoiceProps } from './leaderboard/DrawnChoice';
import GameBoards from './leaderboard/GameBoards';
import { regionsText } from './scores/scoresLinks';

/** How an answer method reads on its button: in one word. */
const METHOD_WORDS: Readonly<Record<AnswerMethod, string>> = {
  click: 'Clicking',
  pick: 'Picking',
  type: 'Typing',
};

/**
 * A game's leaderboards (ADRs 0014, 0063): each player's best round, on the whole world or one
 * region. The page is a game's, so its two questions are on it together, but its URL is
 * one board's (`/leaderboard/capital?region=europe&answer=type`): choosing the other question
 * changes the mode. Only rounds without territories are on a board (ADR 0046): an old link with
 * `?territories=on` shows the board without. Public.
 */
function LeaderboardScreen() {
  const { modeId = '' } = useParams();
  const mode = findGameMode(modeId);
  const game = roundsGameOf(modeId);
  if (!mode || !game) return <NoGame>There is no game called “{modeId}”.</NoGame>;
  // A question without boards (ADR 0076): the game's own.
  if (rankedMethods(mode).length === 0) {
    return (
      <Navigate
        to={leaderboardLink(game.modes[0].id, defaultAnswerMethod(game.modes[0].id), [])!}
        replace
      />
    );
  }
  return <RoundsLeaderboard mode={mode} game={game} />;
}

function NoGame({ children }: { children: ReactNode }) {
  return (
    <section className="leaderboard-screen">
      <PageTitle title={pageTitle('Leaderboard')} />
      <h1>Leaderboard</h1>
      <p>{children}</p>
      <p>
        <Link to="/leaderboard">See the leaderboards</Link>
      </p>
    </section>
  );
}

/** Loads the board, and the player's rank on every region's. */
function useLoaders(
  modeId: string,
  method: AnswerMethod,
  region: string | null,
  username: string | null,
) {
  const api = useLeaderboardsApi();
  const loadBoard = useCallback(async () => {
    const board = await api.board(modeId, method, region);
    return { key: JSON.stringify([modeId, method, region]), username, board };
  }, [api, modeId, method, region, username]);
  const loadRanks = useCallback(
    // `username`: another player has other ranks.
    () => (username === null ? Promise.resolve([]) : api.ranks(modeId, method)),
    [api, modeId, method, username],
  );
  return { loadBoard, loadRanks };
}

function RoundsLeaderboard({ mode, game }: { mode: GameMode; game: RoundsGame }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { state } = useAuth();
  const { regions, answerMethod: asked } = roundConfigFromSearch(mode.id, searchParams);
  const methods = rankedMethods(mode);
  const answerMethod = methods.includes(asked) ? asked : methods[0];
  const modes = game.modes.filter((m) => rankedMethods(m).length > 0);
  // Undefined for several regions: no board stands for them.
  const region = regions.length > 1 ? undefined : (regions[0] ?? null);
  const username = state.status === 'user' ? state.user.username : null;
  const modeId = mode.id;

  const { loadBoard, loadRanks } = useLoaders(modeId, answerMethod, region ?? null, username);

  const show = (next: { modeId?: string; answerMethod?: AnswerMethod; regions?: string[] }) => {
    const id = next.modeId ?? modeId;
    const wanted = next.answerMethod ?? answerMethod;
    // The other question keeps the answer method when it offers it, as on the start screen.
    const offered = findGameMode(id)?.answerMethods.includes(wanted);
    void navigate(
      {
        pathname: `/leaderboard/${id}`,
        search: roundSearchFor({
          modeId: id,
          answerMethod: offered ? wanted : defaultAnswerMethod(id),
          regions: next.regions ?? regions,
        }),
      },
      { replace: true },
    );
  };

  const choices: DrawnChoiceProps[] = [];
  if (modes.length > 1) {
    choices.push({
      legend: 'Question',
      name: 'question',
      options: modes.map(({ id, title }) => ({ value: id, label: title })),
      checked: modeId,
      onChoose: (id) => show({ modeId: id }),
    });
  }
  if (methods.length > 1) {
    choices.push({
      legend: 'Answer by',
      name: 'answer',
      options: methods.map((method) => ({ value: method, label: METHOD_WORDS[method] })),
      checked: answerMethod,
      onChoose: (method) => show({ answerMethod: method as AnswerMethod }),
    });
  }

  // "Name the capital, typing: Europe", "Pick the flag: Whole world".
  const method =
    mode.answerMethods.length > 1 ? `, ${ANSWER_METHOD_LABELS[answerMethod].toLowerCase()}` : '';
  return (
    <GameBoards
      game={game}
      ranked={rankedTitle(game)}
      // Names the board like the game page's heading (ADR 0031); several regions are on none.
      title={pageTitle(
        'Leaderboard',
        ...roundTitleParts(mode, { answerMethod, regions: region === undefined ? [] : regions }),
      )}
      boardTitle={`${mode.title}${method}: ${regionsText(regions)}`}
      choices={choices}
      regions={{ region, onChoose: (chosen) => show({ regions: chosen }) }}
      // Waits for the session, so a logged-in player's board isn't loaded twice.
      loadBoard={state.status === 'loading' || region === undefined ? null : loadBoard}
      loadRanks={username === null ? null : loadRanks}
      // To the game's start page, not into a round (ADR 0052).
      play={{
        pathname: `/games/${modeId}`,
        search: roundSearchFor({ modeId, answerMethod, regions }),
      }}
    />
  );
}

export default LeaderboardScreen;
