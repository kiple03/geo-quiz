import { useId, useMemo } from 'react';
import type { FoundState, GlobeMap } from '../../data/progress';
import type { Country, WorldTopology } from '../../data/types';
import { REGIONS, type Region } from '../../game/regions';
import Glide from '../../ui/Glide';
import type { GlobePlaces } from './globePlaces';
import RegionMap from './RegionMap';
import StateSwatch from './StateSwatch';
import { countStates, globeCountries, shadesFor, STATE_TITLES, stateOf } from './states';

/** What is left to find comes first. */
const STATES: readonly FoundState[] = ['notYet', 'spotted', 'discovered'];

interface RegionListProps {
  world: WorldTopology;
  countries: readonly Country[];
  map: GlobeMap;
  places: GlobePlaces;
  /** The region opened (`Region.name`); one at a time. */
  open: string | null;
  onOpen: (region: string | null) => void;
  picked: string | null;
  onPick: (id: string) => void;
}

/**
 * The regions beside the globe (ADR 0057): a small map and the counts, and opened the countries
 * by state. It says all the globe shows, for keyboard and screen reader players too.
 */
function RegionList(props: RegionListProps) {
  const { countries } = props;
  const shades = useMemo(() => shadesFor(globeCountries(countries)), [countries]);
  return (
    <ol className="region-list" aria-label="Regions">
      {REGIONS.map((region) => (
        <RegionEntry key={region.name} {...props} region={region} shades={shades} />
      ))}
    </ol>
  );
}

function RegionEntry({
  region,
  shades,
  world,
  countries,
  map,
  places,
  open,
  onOpen,
  picked,
  onPick,
}: RegionListProps & { region: Region; shades: ReadonlyMap<string, number> }) {
  const id = useId();
  const own = globeCountries(countries, [region.name]);
  const counts = countStates(map, own);
  const isOpen = open === region.name;
  const finished = own.length > 0 && counts.discovered === own.length;
  return (
    <li className="region-entry">
      <h2 className="region-entry-heading">
        <button
          type="button"
          className="region-entry-button"
          aria-expanded={isOpen}
          aria-controls={id}
          onClick={() => onOpen(isOpen ? null : region.name)}
        >
          <RegionMap {...{ world, countries, region, map, places, shades }} />
          <span className="region-entry-name lettering">
            {region.label}
            {finished && <FinishedStar tint={region.tint} />}
          </span>
          <span className="visually-hidden">, </span>
          <span className="region-entry-count">
            <b className="figure">{counts.discovered}</b> of {own.length}
            <span className="visually-hidden"> discovered, </span>
          </span>
          <span className="region-entry-words note">
            {finished ? 'finished' : `${counts.spotted} spotted, ${counts.notYet} not yet`}
          </span>
          <svg className="region-entry-chevron" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2 4l4 4 4-4" />
          </svg>
        </button>
      </h2>
      <Glide>
        <div id={id} hidden={!isOpen}>
          {isOpen && (
            <div className="region-entry-open">
              {STATES.map((state) => {
                const list = own
                  .filter((country) => stateOf(map, country.id) === state)
                  .sort((a, b) => a.name.localeCompare(b.name));
                if (list.length === 0) return null;
                return (
                  <section key={state} className="region-state" aria-labelledby={`${id}-${state}`}>
                    <h3 id={`${id}-${state}`}>
                      <StateSwatch state={state} tint={region.tint} />
                      {STATE_TITLES[state]} <span>{list.length}</span>
                    </h3>
                    <ul>
                      {list.map((country) => (
                        <li key={country.id}>
                          <button
                            type="button"
                            aria-pressed={picked === country.id}
                            onClick={() => onPick(country.id)}
                          >
                            {country.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </Glide>
    </li>
  );
}

/** A finished region's mark: a compass star in its colour. */
function FinishedStar({ tint }: { tint: Region['tint'] }) {
  return (
    <svg
      className="finished-star"
      viewBox="-12 -12 24 24"
      aria-hidden="true"
      style={{ fill: `var(--tint-${tint})` }}
    >
      <path d="M0-11 2.6-2.6 11 0 2.6 2.6 0 11-2.6 2.6-11 0-2.6-2.6Z" />
      <path d="M-6-6 6 6M-6 6 6-6" />
    </svg>
  );
}

export default RegionList;
