import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { useAuth } from '../../auth/authContext';
import { useGameData } from '../../data/gameDataContext';
import type { GameData } from '../../data/load';
import type { VoyageApi, VoyageQuestion } from '../../data/voyage';
import { useVoyageApi } from '../../data/voyageContext';
import { warmPaper } from '../../map/paper/paperPress';
import { autoAdvanceFor, useSpeedrun } from '../../settings/speedrun';
import CornerGlobe from '../../ui/CornerGlobe';
import PageTitle from '../../ui/PageTitle';
import { pageTitle } from '../../ui/titles';
import { roundReducer, roundResult, startRound } from '../engine/round';
import { defaultRoundConfig } from '../engine/types';
import '../game.css';
import { findGameMode } from '../modes/registry';
import RoundQuestion from '../RoundQuestion';
import { useOwnerLeft } from '../useOwner';
import {
  finishedVoyage,
  keepFinishedVoyage,
  keepPlayingVoyage,
  markArriving,
  playingVoyage,
  type PlayingVoyage,
} from './keptVoyage';
import { loadVoyage } from './loadVoyage';
import { VOYAGE_ID } from './voyageId';

const VOYAGE = '/voyage';

/**
 * The Daily voyage's round at `/play/voyage` (ADR 0068): the day's ten questions, each of its own
 * game, from the server. One try a day: a round that was left goes on where it was, and its clock
 * has gone on too. Once finished it is kept for the voyage's page, which sends it and shows
 * the way to the day's country.
 */
function VoyageRoundScreen() {
  useEffect(warmPaper, []);
  const game = useGameData(['world']);
  const { state: auth } = useAuth();
  const username = auth.status === 'user' ? auth.user.username : undefined;
  const { playing, player, failed, retry } = useDayRound(
    // The clock runs from the first question on: not while the map is still loading.
    auth.status !== 'loading' && game.status === 'ready',
    username,
  );
  const ownerLeft = useOwnerLeft(playing?.owner ?? player);
  // Another player, or a guest, gets a round of their own (ADR 0079).
  if (ownerLeft) return <Navigate to={VOYAGE} replace />;
  const error = failed || game.status === 'error';
  return (
    <section className="game-screen">
      <PageTitle title={pageTitle('Daily voyage')} />
      <div className="game-title-line">
        <h1>Daily voyage</h1>
        <Link to={VOYAGE} className="leave-round">
          Leave round
        </Link>
      </div>
      <div className="round-card">
        <CornerGlobe />
        <div className="round-card-body">
          {error ? (
            <div role="alert">
              <p>The voyage can’t be reached right now.</p>
              <button
                type="button"
                className="button"
                onClick={() => {
                  if (failed) retry();
                  if (game.status === 'error') game.retry();
                }}
              >
                Try again
              </button>
            </div>
          ) : playing && game.status === 'ready' ? (
            <DayRound
              key={`${playing.date} ${playing.owner ?? ''}`}
              kept={playing}
              username={username}
              data={game.data}
            />
          ) : (
            <p role="status">Loading the round…</p>
          )}
        </div>
      </div>
    </section>
  );
}

/** Whether `username`, known late, goes on with the round on screen: not if they have their own. */
function isFor({ owner }: PlayingVoyage, username: string) {
  if (owner !== undefined) return owner.toLowerCase() === username.toLowerCase();
  return (playingVoyage(username) ?? finishedVoyage(username))?.owner === undefined;
}

/** False also when the server can't say. */
const hasArrived = (api: VoyageApi, username: string) =>
  loadVoyage(api, username).then(
    (voyage) => voyage?.arrival != null,
    () => false,
  );

/** The round the player left, or the day's; a player who finished it goes to the voyage. */
function useDayRound(canBegin: boolean, username: string | undefined) {
  const api = useVoyageApi();
  const navigate = useNavigate();
  const [playing, setPlaying] = useState<PlayingVoyage>();
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  // A session that ends in the round changes nothing; someone else gets a round of their own.
  const [player, setPlayer] = useState(username);
  if (username !== undefined && username !== player) {
    if (player !== undefined || (playing && !isFor(playing, username))) setPlaying(undefined);
    setPlayer(username);
  }
  const needed = canBegin && !playing;
  useEffect(() => {
    if (!needed) return;
    let current = true;
    const load = async (): Promise<PlayingVoyage | undefined> => {
      if (finishedVoyage(player)) return undefined;
      const left = playingVoyage(player);
      // A guest's isn't for a player who has arrived already.
      const isGuests = player !== undefined && left?.owner === undefined;
      if (left && !(isGuests && (await hasArrived(api, player)))) return left;
      const [voyage, round] = await Promise.all([loadVoyage(api, player), api.round()]);
      if (!voyage || voyage.arrival) return undefined;
      // The round's own settings: each question has those of its game.
      const config = defaultRoundConfig(VOYAGE_ID, 'pick');
      return { ...round, state: startRound(config, round.questions, Date.now()), owner: player };
    };
    load().then(
      (round) => {
        if (!current) return;
        if (round) setPlaying(round);
        else navigate(VOYAGE, { replace: true });
      },
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [api, navigate, needed, player, tries]);
  const retry = useCallback(() => {
    setFailed(false);
    setTries((n) => n + 1);
  }, []);
  return { playing, player, failed, retry };
}

interface DayRoundProps {
  kept: PlayingVoyage;
  username: string | undefined;
  data: GameData;
}

function DayRound({ kept, username, data }: DayRoundProps) {
  const { questions, date, until } = kept;
  const [state, dispatch] = useReducer(roundReducer, kept.state);
  const navigate = useNavigate();
  const owner = useRef(kept.owner);

  // The games of the round get their pictures ready.
  useEffect(() => {
    for (const id of new Set(questions.map(({ modeId }) => modeId))) {
      findGameMode(id)?.preload?.(
        questions.filter(({ modeId }) => modeId === id),
        data,
      );
    }
  }, [questions, data]);

  // Kept after every change; a player who logs in meanwhile takes it over (as `RoundView`).
  useEffect(() => {
    if (username !== undefined) owner.current = username;
    const result = roundResult(state);
    if (!result) {
      keepPlayingVoyage({ date, until, questions, state, owner: owner.current });
      return;
    }
    const { startedAt, finishedAt, answers } = result;
    keepFinishedVoyage({ round: { date, startedAt, finishedAt, answers }, owner: owner.current });
    markArriving(date);
    navigate(VOYAGE, { replace: true });
  }, [state, username, date, until, questions, navigate]);

  const autoAdvanceMs = autoAdvanceFor(useSpeedrun().choice);
  const [firstShown] = useState(state.current);
  const { modeId, method }: VoyageQuestion = questions[state.current];
  const config = useMemo(
    () => ({ ...defaultRoundConfig(modeId, method), autoAdvanceMs }),
    [modeId, method, autoAdvanceMs],
  );
  const mode = findGameMode(modeId);
  if (state.phase === 'finished' || !mode) return null;
  return (
    <RoundQuestion
      state={state}
      dispatch={dispatch}
      mode={mode}
      data={data}
      config={config}
      // The map goes on from where it was only if it was on screen just before.
      firstShown={state.current === firstShown || questions[state.current - 1]?.modeId !== modeId}
      finishLabel="Finish"
      // Marks from other games would mislead: "Which country is marked?"
      cleanMap
    />
  );
}

export default VoyageRoundScreen;
