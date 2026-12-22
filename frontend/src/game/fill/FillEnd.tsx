import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { scrollToTop } from '../../app/pageScroll';
import type { GameData } from '../../data/load';
import { focusInPlace } from '../../ui/focusInPlace';
import RegionPicker from '../RegionPicker';
import { REGIONS } from '../regions';
import { roundSearchFor } from '../settings';
import { durationOf, type FillGame, type FillSettings } from './fillGame';
import { FILL_ID, formatFillClock, onBoard } from './fillSettings';
import type { RegionFound } from './WorldFlags';

interface FillEndProps {
  game: FillGame;
  data: GameData;
  settings: FillSettings;
  missed: readonly string[];
  regions: readonly RegionFound[];
  /** The world game's flags, for a full map. */
  worldFlags: ReactNode;
  /** A missed name picked: shown on the map. */
  onPick: (id: string) => void;
  /** A new game in the region picked for it (null: the whole world). */
  onPlayAgain: (region: string | null) => void;
  /** The best, "The whole map." and the place (FillSaveNote), under the result. */
  note?: ReactNode;
}

/**
 * The end of a game (ADR 0044): the count and clock stay where they were; the field, message
 * and flags give way to the result, the list of missed names by region, and "Play again".
 */
function FillEnd({
  game,
  data,
  settings,
  missed,
  regions,
  worldFlags,
  onPick,
  onPlayAgain,
  note,
}: FillEndProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The field is gone: focus to the result, which screen readers then read. On a phone the
  // player scrolled down to "Give up": the count and time come first again (ADR 0044).
  useLayoutEffect(() => {
    scrollToTop();
    focusInPlace(headingRef.current);
  }, []);
  // Where the next game is (ADR 0051): here again until another region is picked.
  const [nextRegion, setNextRegion] = useState(settings.region);
  const nextRegions = nextRegion ? [nextRegion] : [];
  const full = game.end === 'full';
  const time = formatFillClock(durationOf(game));
  const missedSet = new Set(missed);
  const groups = REGIONS.map((region) => ({
    region,
    names: missed
      .map((id) => data.countriesById.get(id))
      .filter((c) => c !== undefined && c.region === region.name)
      .map((c) => c!)
      .sort((a, b) => a.name.localeCompare(b.name)),
    count: regions.find((r) => r.name === region.name),
  })).filter((group) => group.names.length > 0);
  const isWorld = settings.region === null;

  return (
    <>
      <div className="fill-summary">
        <h2 ref={headingRef} tabIndex={-1} className="visually-hidden">
          {full ? 'The whole map' : 'Game over'}: {game.found.length} of {game.total} in {time}
        </h2>
        {note}
      </div>
      {!full && missed.length > 0 && (
        <section className="fill-missed" aria-labelledby="fill-missed-heading">
          <h3 id="fill-missed-heading" className="fill-missed-head">
            <span>{missedSet.size} missed</span>
            <span className="fill-missed-hint">Pick one to find it</span>
          </h3>
          {groups.map(({ region, names, count }) => (
            <div key={region.name} className="fill-missed-group">
              <p className={`fill-missed-region fill-region--${region.tint}`}>
                <span className="fill-swatch" aria-hidden="true" />
                <strong>{region.label}</strong>
                {count && (
                  <span className="fill-missed-count figure">
                    {count.found.length} of {count.total}
                  </span>
                )}
              </p>
              <ul className="fill-missed-names">
                {names.map((country) => (
                  <li key={country.id}>
                    <button
                      type="button"
                      className="fill-missed-name"
                      onClick={() => onPick(country.id)}
                    >
                      {country.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
      {full && isWorld && <div className="fill-missed">{worldFlags}</div>}
      <div className="fill-end-actions">
        <RegionPicker
          legend="Region for the next map"
          regions={nextRegions}
          onChoose={([region = null]) => setNextRegion(region)}
          className="fill-end-regions"
        />
        <button
          type="button"
          className="button button--map"
          onClick={() => onPlayAgain(nextRegion)}
        >
          Play again
        </button>
        <div className="fill-end-links">
          <Link
            to={{
              pathname: '/',
              search: roundSearchFor({ regions: nextRegions }),
            }}
          >
            Back to the atlas
          </Link>
          {onBoard(settings) && <Link to={`/leaderboard/${FILL_ID}`}>Leaderboard</Link>}
        </div>
      </div>
    </>
  );
}

export default FillEnd;
