import type { Position } from 'geojson';
import { useEffect, useMemo, useState, type RefObject } from 'react';
import { useGameData } from '../../data/gameDataContext';
import { requireDataset, type GameData } from '../../data/load';
import type { AtlasFacts, VoyageDay } from '../../data/voyage';
import { FlagImage } from '../../flags/CountryFlag';
import { countryDetail } from '../../map/detail';
import { atlasFrame, outerRings, worldRings } from './atlasMap';
import './AtlasPage.css';

interface AtlasPageProps {
  ref: RefObject<HTMLDialogElement | null>;
  day: VoyageDay;
  atlas: AtlasFacts;
}

/** What "About the Bahamas" opens: the country's page in an atlas. */
function AtlasPage({ ref, day, atlas }: AtlasPageProps) {
  const game = useGameData(['world']);
  const data = game.status === 'ready' ? game.data : null;
  const capital = data?.countriesById.get(day.countryId)?.capitals[0];
  return (
    <dialog
      ref={ref}
      className="atlas-page"
      aria-labelledby="atlas-page-title"
      // Outside the page, on the shade.
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <button
        type="button"
        className="atlas-page-close"
        aria-label="Close"
        onClick={() => ref.current?.close()}
      >
        ×
      </button>
      <div className="atlas-page-sheet">
        <div className="atlas-page-map">
          {data && <AtlasMap data={data} countryId={day.countryId} atlas={atlas} />}
        </div>
        <div className="atlas-page-text">
          <div className="atlas-page-head">
            <FlagImage id={day.countryId} />
            <div>
              <h2 id="atlas-page-title">{day.name}</h2>
              <p>{capital ?? '\u00a0'}</p>
            </div>
          </div>
          <ul>
            {atlas.facts.map((fact) => (
              <li key={fact}>
                {fact.split('*').map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}
              </li>
            ))}
          </ul>
          <div className="atlas-page-strip" style={{ backgroundImage: `url("${atlas.strip}")` }} />
        </div>
      </div>
    </dialog>
  );
}

function AtlasMap({
  data,
  countryId,
  atlas,
}: {
  data: GameData;
  countryId: string;
  atlas: AtlasFacts;
}) {
  const world = requireDataset(data, 'world');
  const { frame, own, others } = useMemo(() => {
    const frame = atlasFrame(atlas.frame);
    const rings = worldRings(world, countryId);
    return { frame, own: frame.path(rings.own), others: frame.path(rings.others) };
  }, [atlas, world, countryId]);
  const detail = useDetailRings(countryId);
  const land = useMemo(() => (detail ? frame.path(detail) : own), [detail, frame, own]);

  const { width, height, place } = frame;
  const country = data.countriesById.get(countryId);
  const capital = country?.capitalPositions[0];
  const [cx, cy] = capital ? place(capital) : [0, 0];
  const [lx, ly] = place(atlas.landmark.at);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={atlas.description}>
      <path className="atlas-map-grid" d={gridPath(atlas.frame, place)} />
      <path className="atlas-map-shallow" d={land} />
      <path className="atlas-map-shore" d={others + land} />
      <path className="atlas-map-land" d={others} />
      <path className="atlas-map-country" d={land} />
      {atlas.labels.map(({ text, at, sea }) => {
        const [x, y] = place(at);
        return (
          <text key={text} x={x} y={y} className={sea ? 'atlas-map-sea' : 'atlas-map-neighbour'}>
            {text}
          </text>
        );
      })}
      {capital && (
        <>
          <circle className="atlas-map-dot" cx={cx} cy={cy} r={7} />
          <text x={cx - 14} y={cy - 14} textAnchor="end">
            {country?.capitals[0]}
          </text>
        </>
      )}
      <path className="atlas-map-cross" d={`M${lx - 7} ${ly - 7}l14 14m0-14l-14 14`} />
      <text className="atlas-map-landmark" x={lx + 15} y={ly + 3}>
        {atlas.landmark.name}
      </text>
    </svg>
  );
}

/** A line every two degrees, well past the frame. */
function gridPath(
  [west, south, east, north]: AtlasFacts['frame'],
  place: (p: Position) => number[],
) {
  let d = '';
  for (let lon = Math.floor(west / 2) * 2 - 6; lon <= east + 6; lon += 2) {
    d += `M${place([lon, north + 6]).join(' ')}L${place([lon, south - 6]).join(' ')}`;
  }
  for (let lat = Math.floor(south / 2) * 2 - 6; lat <= north + 6; lat += 2) {
    d += `M${place([west - 8, lat]).join(' ')}L${place([east + 8, lat]).join(' ')}`;
  }
  return d;
}

/** The country's finer shape once it is loaded; without it the map's own does. */
function useDetailRings(countryId: string): Position[][] | null {
  const [rings, setRings] = useState<Position[][] | null>(null);
  useEffect(() => {
    let current = true;
    countryDetail(countryId).then(
      (detail) => {
        if (current && detail) setRings(outerRings(detail.land));
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [countryId]);
  return rings;
}

export default AtlasPage;
