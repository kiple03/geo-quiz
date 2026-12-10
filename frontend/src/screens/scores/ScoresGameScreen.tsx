import { useRef } from 'react';
import { Link, useParams } from 'react-router';
import type { SettingsBest } from '../../data/rounds';
import { bestAmong } from '../../data/rounds';
import type { GameMode } from '../../game/modes/types';
import { findGameMode } from '../../game/modes/registry';
import { REGIONS } from '../../game/regions';
import { ANSWER_METHOD_LABELS } from '../../game/settings';
import { formatClock, isoDuration } from '../format';
import { scoresBackState } from './scoresLinks';
import '../ScoresScreen.css';
import '../scoresTable.css';
import { MoreRounds, RoundsTable, ScoresNotReady } from './ScoresParts';
import { useMyScores } from './useMyScores';

/** A record sheet's row: the whole world, one region, or any several together. */
interface SheetRow {
  key: string;
  label: string;
  /** A shorter label for phones. */
  narrow?: string;
  includes: (regions: readonly string[]) => boolean;
}

const SHEET_ROWS: readonly SheetRow[] = [
  {
    key: 'world',
    label: 'Whole world',
    narrow: 'World',
    includes: (regions) => regions.length === 0,
  },
  ...REGIONS.map((region) => ({
    key: region.slug,
    label: region.label,
    includes: (regions: readonly string[]) => regions.length === 1 && regions[0] === region.name,
  })),
];

const SEVERAL: SheetRow = {
  key: 'several',
  label: 'Several regions',
  narrow: 'Several',
  includes: (regions) => regions.length > 1,
};

/**
 * One game's scores (`/scores/:modeId`, issue #53): a record sheet with the best round
 * for each region (down) and answer method (across), then the game's rounds, five more
 * at a time. "My scores" goes back to the contents, with focus on this game's line.
 */
function ScoresGameScreen() {
  const { modeId = '' } = useParams();
  const mode = findGameMode(modeId);
  if (!mode) {
    return (
      <section className="scores-screen">
        <h1>My scores</h1>
        <p>There is no game called “{modeId}”.</p>
        <p>
          <Link to="/scores">Back to My scores</Link>
        </p>
      </section>
    );
  }
  return <GameScores key={mode.id} mode={mode} />;
}

function GameScores({ mode }: { mode: GameMode }) {
  const scores = useMyScores(mode.id);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { result } = scores;
  const ready = result?.status === 'ready' && scores.authStatus === 'user' ? result : null;
  const bests = ready?.bests?.filter((best) => best.modeId === mode.id) ?? null;
  const played = bests?.reduce((sum, best) => sum + best.played, 0) ?? 0;

  return (
    <section className="scores-screen">
      <p className="scores-back">
        <Link to="/scores" state={scoresBackState(mode.id)}>
          <span aria-hidden="true">← </span>My scores
        </Link>
      </p>
      <h1 ref={headingRef} tabIndex={-1}>
        {mode.title}
      </h1>
      {ready === null ? (
        <ScoresNotReady scores={scores} heading={headingRef} />
      ) : ready.rounds.length === 0 ? (
        <p>
          Not played yet. <Link to={`/games/${mode.id}`}>Play {mode.title}</Link>
        </p>
      ) : (
        <>
          {bests === null ? (
            <p>Your best rounds can’t be shown right now.</p>
          ) : (
            <>
              <p className="scores-lede">
                Your best round for each region and answer method. {played}{' '}
                {played === 1 ? 'round' : 'rounds'} played.
              </p>
              <RecordSheet mode={mode} bests={bests} />
            </>
          )}
          <section className="scores-section" aria-labelledby="scores-game-rounds-heading">
            <h2 id="scores-game-rounds-heading">Rounds</h2>
            <RoundsTable
              rounds={ready.rounds.slice(0, ready.shown)}
              labelledBy="scores-game-rounds-heading"
              showGame={false}
              rowsRef={scores.rowsRef}
            />
            <MoreRounds scores={scores} />
          </section>
        </>
      )}
    </section>
  );
}

/** Regions down, answer methods across; time in bold with the score under it, "—" if never played. */
function RecordSheet({ mode, bests }: { mode: GameMode; bests: readonly SettingsBest[] }) {
  const rows = bests.some((best) => SEVERAL.includes(best.regions))
    ? [...SHEET_ROWS, SEVERAL]
    : SHEET_ROWS;
  return (
    <div className="scores-table-wrap">
      <table
        className="scores-table scores-sheet"
        aria-label={`${mode.title}: best round per region and answer method`}
      >
        <colgroup>
          <col />
          {mode.answerMethods.map((method) => (
            <col key={method} className="scores-col-sheet" />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Region</th>
            {mode.answerMethods.map((method) => (
              <th key={method} scope="col" className="scores-number">
                {ANSWER_METHOD_LABELS[method]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row" className="scores-lead">
                <span className="scores-lead-line">
                  <span className="scores-lead-text">
                    {row.narrow ? (
                      <>
                        <span className="scores-wide">{row.label}</span>
                        <span className="scores-narrow">{row.narrow}</span>
                      </>
                    ) : (
                      row.label
                    )}
                  </span>
                </span>
              </th>
              {mode.answerMethods.map((method) => {
                const best = bestAmong(
                  bests,
                  (b) => b.method === method && row.includes(b.regions),
                );
                return best ? (
                  <td key={method} className="scores-number scores-sheet-cell">
                    <time className="scores-sheet-time" dateTime={isoDuration(best.durationMs)}>
                      {formatClock(best.durationMs)}
                    </time>
                    <span className="scores-sheet-score">
                      <strong>{best.score}</strong> of {best.total}
                    </span>
                  </td>
                ) : (
                  <td key={method} className="scores-number scores-none">
                    <span aria-hidden="true">—</span>
                    <span className="visually-hidden">not played</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default ScoresGameScreen;
