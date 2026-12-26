import type { BoardScene, VoyageEntry } from '../../data/voyage';
import { IslandMark } from '../../ui/Island';
import { formatClock } from '../format';
import footWideUrl from './board-foot-wide.webp';
import footUrl from './board-foot.webp';
import './VoyageBoard.css';
import { WIDE } from './wide';

/**
 * Today's leaderboard: the first three in a painting on the page's own paper, the leader large
 * in the middle, then everyone in a list. The painting follows the kind of country, so before
 * the round (`scene` null) the three are on foot, which gives nothing away.
 */
function VoyageBoard({ entries, scene }: { entries: VoyageEntry[]; scene: BoardScene | null }) {
  const [first, second, third] = entries;
  return (
    <section className="voyage-board" aria-labelledby="voyage-board-title">
      <h2 id="voyage-board-title">Daily leaderboard</h2>
      <div className="voyage-leaders" aria-hidden="true">
        <picture key={scene?.narrow}>
          <source media={WIDE} srcSet={scene?.wide ?? footWideUrl} width={2800} height={560} />
          <img src={scene?.narrow ?? footUrl} alt="" width={1600} height={800} />
        </picture>
        {[second, third, first].map(
          (entry) =>
            entry && (
              <p
                key={entry.username}
                className={`voyage-leader voyage-leader--${entries.indexOf(entry) + 1}`}
              >
                <b>{entries.indexOf(entry) + 1}</b>
                <IslandMark name={entry.username} />
                <span>{entry.username}</span>
              </p>
            ),
        )}
      </div>
      <ol className="voyage-list">
        {entries.map(({ username, score, durationMs, you }, i) => (
          <li key={username} className={you ? 'voyage-list-you' : undefined}>
            <b>{i + 1}</b>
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
