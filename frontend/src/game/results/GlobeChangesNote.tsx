import type { GameData } from '../../data/load';
import type { GlobeChanges } from '../../data/progress';
import StateSwatch from '../../screens/progress/StateSwatch';
import { findRegionByName, WORLD_TINT } from '../regions';
import './GlobeChangesNote.css';

interface GlobeChangesNoteProps {
  changes: GlobeChanges;
  /** The round's: one region's countries are shown in its colour. */
  regions: readonly string[];
  data: GameData;
}

/**
 * What the round changed on the player's globe (ADR 0057): "4 newly discovered", with their
 * names. Nothing when it changed nothing.
 */
function GlobeChangesNote({ changes, regions, data }: GlobeChangesNoteProps) {
  const groups = [
    { state: 'discovered', words: 'newly discovered', ids: changes.discovered },
    { state: 'spotted', words: 'spotted', ids: changes.spotted },
    { state: 'undiscovered', words: 'faded back', ids: changes.faded },
  ] as const;
  if (groups.every(({ ids }) => ids.length === 0)) return null;
  const region = regions.length === 1 ? findRegionByName(regions[0]) : undefined;
  return (
    <section className="globe-changes" aria-labelledby="globe-changes-heading">
      <h3 id="globe-changes-heading" className="lettering">
        On your globe
      </h3>
      <ul>
        {groups
          .filter(({ ids }) => ids.length > 0)
          .map(({ state, words, ids }) => (
            <li key={state}>
              <StateSwatch state={state} tint={region?.tint ?? WORLD_TINT} />
              <span>
                <strong>
                  {ids.length} {words}
                </strong>{' '}
                <span className="note">
                  {ids.map((id) => data.countriesById.get(id)?.name ?? id).join(', ')}
                </span>
              </span>
            </li>
          ))}
      </ul>
    </section>
  );
}

export default GlobeChangesNote;
