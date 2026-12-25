import type { VoyageEntry } from '../../data/voyage';
import { IslandMark } from '../../ui/Island';
import { formatClock } from '../format';
import footUrl from './board-foot.webp';
import './VoyageBoard.css';

/**
 * Today's leaderboard: the first three in a painting on the page's own paper, the leader large
 * in the middle, then everyone in a list. The painting follows the kind of country, so before
 * the round (`scene` null) the three are on foot, which gives nothing away.
 */
function VoyageBoard({ entries, scene }: { entries: VoyageEntry[]; scene: string | null }) {
  const [first, second, third] = entries;
  return (
    <section className="voyage-board" aria-labelledby="voyage-board-title">
      <h2 id="voyage-board-title">Daily leaderboard</h2>
      <div className="voyage-leaders" aria-hidden="true">
        <img key={scene} src={scene ?? footUrl} alt="" width={1600} height={800} />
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
