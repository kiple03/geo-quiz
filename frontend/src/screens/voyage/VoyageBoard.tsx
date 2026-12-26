import type { BoardScene, VoyageEntry } from '../../data/voyage';
import { IslandMark } from '../../ui/Island';
import { formatClock } from '../format';
import bannerUrl from './board-banner.webp';
import sealUrl from './board-seal.webp';
import slipUrl from './board-slip.webp';
import { usePicturesReady } from './picturesReady';
import './VoyageBoard.css';
import { LEADERS, paintingOf, paintingUrl } from './scenes';
import { WIDE } from './wide';

/**
 * Today's leaderboard: the first three in a painting on the page's own paper, the leader large
 * in the middle, then everyone in a list. The painting follows the kind of country, so before
 * the round (`scene` null) the three are on foot, which gives nothing away.
 * A place nobody has taken yet is a pen drawing with an empty slip.
 */
function VoyageBoard({
  entries,
  scene,
  waits = false,
}: {
  entries: VoyageEntry[];
  scene: BoardScene | null;
  /** For what is above it on the page. */
  waits?: boolean;
}) {
  const players = Math.min(entries.length, LEADERS);
  const painting = paintingOf(scene, players);
  const ready = usePicturesReady([paintingUrl(scene, players), bannerUrl, sealUrl, slipUrl]);
  return (
    <section
      className={`voyage-board${ready && !waits ? '' : ' voyage-board--waiting'}`}
      aria-labelledby="voyage-board-title"
    >
      <h2 id="voyage-board-title">Daily leaderboard</h2>
      <div className="voyage-leaders" aria-hidden="true">
        <picture key={scene ?? 'foot'}>
          <source media={WIDE} srcSet={painting.wide} width={2800} height={560} />
          <img src={painting.narrow} alt="" width={1600} height={800} />
        </picture>
        {/* The leader's is on top. */}
        {[2, 3, 1].map((place) => {
          const entry = entries.at(place - 1);
          return entry ? (
            <p key={place} className={`voyage-leader day-colours voyage-leader--${place}`}>
              <b>{entry.rank ?? place}</b>
              <IslandMark name={entry.username} />
              <span>{entry.username}</span>
            </p>
          ) : (
            <p
              key={place}
              className={`voyage-leader day-colours voyage-leader--${place} voyage-leader--free`}
            >
              <b>{place}</b>
              <span />
            </p>
          );
        })}
      </div>
      <ol className="voyage-list">
        {entries.map(({ rank, username, score, durationMs, you }, i) => (
          <li key={username} className={you ? 'voyage-list-you' : undefined}>
            <b>{rank ?? i + 1}</b>
            <IslandMark name={username} />
            <span className="voyage-list-name">{username}</span>
            <span className="voyage-list-result">
              {score < 10 && `${score}/10 · `}
              {formatClock(durationMs, { tenths: true })}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default VoyageBoard;
