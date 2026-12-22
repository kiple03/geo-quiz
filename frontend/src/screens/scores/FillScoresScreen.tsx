import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import BackLine from '../../app/BackLine';
import { useAuth } from '../../auth/authContext';
import { authLinkState } from '../../auth/returnTo';
import { ApiError } from '../../data/api';
import { fillBestFor, type FillBest, type SavedFill } from '../../data/fillResults';
import { useFillResultsApi } from '../../data/fillResultsContext';
import { FILL_ID, FILL_TITLE, formatFillClock } from '../../game/fill/fillSettings';
import { REGIONS, findRegionByName } from '../../game/regions';
import PageTitle from '../../ui/PageTitle';
import { pageTitle } from '../../ui/titles';
import { dateFormat, isoDuration } from '../format';
import '../ScoresScreen.css';
import '../scoresTable.css';
import { scoresBackState } from './scoresLinks';

type Loaded =
  | { status: 'ready'; bests: FillBest[]; games: SavedFill[]; next: string | null }
  | { status: 'error'; message: string };

const ROWS = [
  { region: null, label: 'Whole world', narrow: 'World' },
  ...REGIONS.map((region) => ({ region: region.name, label: region.label, narrow: undefined })),
];

const areaText = (region: string | null) =>
  region === null ? 'Whole world' : (findRegionByName(region)?.label ?? region);

/**
 * Fill the map's scores (`/scores/fill-the-map`, ADR 0047): a record sheet with the best game
 * for each region (down), normal and hard (across), then the games, newest first, 20 at a time.
 */
function FillScoresScreen() {
  const { state: auth, sessionExpired } = useAuth();
  const api = useFillResultsApi();
  const location = useLocation();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const username = auth.status === 'user' ? auth.user.username : null;
  const [loaded, setLoaded] = useState<{ for: string; value: Loaded } | null>(null);
  const [more, setMore] = useState<'idle' | 'loading' | 'failed'>('idle');

  useEffect(() => {
    if (username === null) return;
    let current = true;
    Promise.all([api.bests(), api.listMine()]).then(
      ([bests, page]) => {
        if (current) {
          setLoaded({
            for: username,
            value: { status: 'ready', bests, games: page.results, next: page.next },
          });
        }
      },
      (error: unknown) => {
        if (!current) return;
        if (error instanceof ApiError && error.status === 401) sessionExpired();
        setLoaded({
          for: username,
          value: { status: 'error', message: 'Your scores can’t be shown right now.' },
        });
      },
    );
    return () => {
      current = false;
    };
  }, [api, username, sessionExpired]);

  const result = loaded && loaded.for === username ? loaded.value : null;

  function showMore() {
    if (result?.status !== 'ready' || result.next === null || more === 'loading') return;
    setMore('loading');
    api.listMine({ before: result.next }).then(
      (page) => {
        setMore('idle');
        setLoaded((old) =>
          old && old.value.status === 'ready'
            ? {
                ...old,
                value: {
                  ...old.value,
                  games: [...old.value.games, ...page.results],
                  next: page.next,
                },
              }
            : old,
        );
      },
      () => setMore('failed'),
    );
  }

  let content;
  if (auth.status === 'anonymous') {
    content = (
      <p>
        <Link to="/login" state={authLinkState(location)}>
          Log in
        </Link>{' '}
        to see your scores.
      </p>
    );
  } else if (auth.status === 'unavailable') {
    content = <p>Your scores can’t be shown right now.</p>;
  } else if (result === null) {
    content = <p role="status">Loading your scores…</p>;
  } else if (result.status === 'error') {
    content = <p role="alert">{result.message}</p>;
  } else if (result.games.length === 0) {
    content = (
      <p>
        Not played yet. <Link to={`/games/${FILL_ID}`}>Play {FILL_TITLE}</Link>
      </p>
    );
  } else {
    const played = result.bests.reduce((sum, best) => sum + best.played, 0);
    content = (
      <>
        <p className="scores-lede">
          Your best map for each region, normal and hard. {played} {played === 1 ? 'map' : 'maps'}{' '}
          played.
        </p>
        <RecordSheet bests={result.bests} />
        <p className="scores-play">
          <Link className="button" to={`/games/${FILL_ID}`}>
            Play this game
          </Link>
        </p>
        <section className="scores-section" aria-labelledby="fill-scores-games-heading">
          <h2 id="fill-scores-games-heading">Maps</h2>
          <GamesTable games={result.games} />
          {result.next !== null && (
            <button
              type="button"
              className="button scores-more"
              aria-disabled={more === 'loading'}
              onClick={showMore}
            >
              {more === 'loading' ? 'Loading…' : 'Show more'}
            </button>
          )}
          {more === 'failed' && <p role="alert">More can’t be shown right now.</p>}
        </section>
      </>
    );
  }

  return (
    <section className="scores-screen">
      <BackLine
        parent={{ pathname: '/scores', label: 'My scores', state: scoresBackState(FILL_ID) }}
      />
      <PageTitle title={pageTitle(FILL_TITLE, 'My scores')} />
      <h1 ref={headingRef} tabIndex={-1}>
        {FILL_TITLE}
      </h1>
      {content}
    </section>
  );
}

function RecordSheet({ bests }: { bests: readonly FillBest[] }) {
  const columns = [
    { hard: false, label: 'Normal' },
    { hard: true, label: 'Hard' },
  ];
  return (
    <div className="scores-table-wrap">
      <table
        className="scores-table scores-sheet"
        aria-label={`${FILL_TITLE}: best map per region, normal and hard`}
      >
        <colgroup>
          <col />
          <col className="scores-col-sheet" />
          <col className="scores-col-sheet" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Region</th>
            {columns.map(({ label }) => (
              <th key={label} scope="col" className="scores-number">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.label}>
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
              {columns.map(({ hard, label }) => {
                const best = fillBestFor(bests, row.region, hard)?.best;
                return best ? (
                  <td key={label} className="scores-number scores-sheet-cell">
                    <time className="scores-sheet-time" dateTime={isoDuration(best.durationMs)}>
                      {formatFillClock(best.durationMs)}
                    </time>
                    <span className="scores-sheet-score">
                      <strong>{best.found}</strong> of {best.total}
                    </span>
                  </td>
                ) : (
                  <td key={label} className="scores-number scores-none">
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

function GamesTable({ games }: { games: readonly SavedFill[] }) {
  return (
    <div className="scores-table-wrap">
      <table className="scores-table" aria-labelledby="fill-scores-games-heading">
        <colgroup>
          <col />
          <col className="scores-col-score" />
          <col className="scores-col-time" />
          <col className="scores-col-date scores-wide" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Map</th>
            <th scope="col" className="scores-number">
              Found
            </th>
            <th scope="col" className="scores-number">
              Time
            </th>
            <th scope="col" className="scores-wide">
              Date
            </th>
          </tr>
        </thead>
        <tbody>
          {games.map((game) => (
            <tr key={game.id}>
              <td className="scores-lead">
                <span className="scores-lead-line">
                  <span className="scores-lead-text">
                    {areaText(game.region)}
                    {game.hard && ' · Hard'}
                  </span>
                </span>
              </td>
              <td className="scores-number">
                <strong>{game.found}</strong> / {game.total}
              </td>
              <td className="scores-number scores-time">
                <time dateTime={isoDuration(game.durationMs)}>
                  {formatFillClock(game.durationMs)}
                </time>
              </td>
              <td className="scores-wide">
                <time dateTime={new Date(game.savedAt).toISOString()}>
                  {dateFormat.format(game.savedAt)}
                </time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default FillScoresScreen;
