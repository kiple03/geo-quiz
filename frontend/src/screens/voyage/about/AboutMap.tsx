import { useEffect, useMemo, useState } from 'react';
import { requireDataset, type GameData } from '../../../data/load';
import type { CountryPlaces } from '../../../data/voyage';
import { countryDetail, type DetailFeature } from '../../../map/detail';
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  countryView,
  landsOf,
  neighbourLabels,
  worldLands,
  type CountryView,
} from './countryView';

/** The finer shapes of a country larger than this wouldn't show. */
const DETAIL_KM = 1500;
/** Half a letter of the capital's name, and how far it is from its dot. */
const HALF_LETTER = 7.6;
const BESIDE = 13;

/** The country on the map, with its capital and what lies round it. */
function AboutMap({
  data,
  countryId,
  places,
}: {
  data: GameData;
  countryId: string;
  places: CountryPlaces;
}) {
  const world = requireDataset(data, 'world');
  const country = data.countriesById.get(countryId);
  const capital = country?.capitals[0];
  const { landmark, seas = [] } = places;
  const drawn = useMemo(() => {
    const countries = worldLands(world);
    const own = countries.find(({ id }) => id === countryId)?.lands ?? [];
    if (own.length === 0) return null;
    const at = data.countriesById.get(countryId)?.capitalPositions[0];
    const view = countryView(own, at);
    const others = countries.flatMap((other) => {
      const lands = other.id === countryId ? [] : view.near(other.lands);
      return lands.length
        ? [{ id: other.id, name: data.countriesById.get(other.id)?.name ?? '', lands }]
        : [];
    });
    return {
      view,
      lands: own,
      own: view.path(own),
      others,
    };
  }, [world, countryId, data]);
  const detail = useDetail(countryId, drawn);
  const paths = useMemo(() => {
    if (!drawn) return null;
    const { view } = drawn;
    const land = drawn.others.map(({ id, lands }) => {
      const finer = detail?.get(id);
      if (!finer) return { fill: view.path(lands), outline: view.path(lands) };
      return {
        fill: view.path(view.near(landsOf(finer.land))),
        outline: view.lines(
          view.near(finer.outline.geometry.coordinates.map((line) => [line])).flat(),
        ),
      };
    });
    const own = detail?.get(countryId);
    return {
      land: land.map(({ fill }) => fill).join(''),
      borders: land.map(({ outline }) => outline).join(''),
      fill: own ? view.path(landsOf(own.land)) : drawn.own,
      outline: own ? view.lines(own.outline.geometry.coordinates) : drawn.own,
    };
  }, [drawn, detail, countryId]);

  const written = useMemo(() => {
    if (!drawn) return null;
    const { view } = drawn;
    const own = detail?.get(countryId);
    const lands = own ? landsOf(own.land) : drawn.lands;
    const others = drawn.others.map(({ id, name, lands }) => {
      const finer = detail?.get(id);
      return { name, lands: finer ? view.near(landsOf(finer.land)) : lands };
    });
    /** A name beside its place, to the left where there is no room. */
    const beside = (name: string, at: readonly number[]) => {
      const [x, y] = view.place([...at]);
      const half = name.length * HALF_LETTER;
      const left = x + BESIDE + 2 * half > MAP_WIDTH - 6;
      return { name, x, y, half, left, middle: left ? x - BESIDE - half : x + BESIDE + half };
    };
    const at = data.countriesById.get(countryId)?.capitalPositions[0];
    const city = capital && at ? beside(capital, at) : null;
    const mark = landmark ? beside(landmark.name, landmark.at) : null;
    const taken = [city, mark].flatMap((label) =>
      label ? [{ x: label.middle, y: label.y, halfWidth: label.half + BESIDE }] : [],
    );
    return {
      city,
      mark,
      neighbours: neighbourLabels(
        view,
        lands,
        others.filter(({ name }) => name),
        taken,
      ),
    };
  }, [drawn, detail, data, countryId, capital, landmark]);

  if (!drawn || !written || !paths) return null;
  const { view } = drawn;
  const { city, mark } = written;
  const { land, borders, fill, outline } = paths;
  const near = written.neighbours.map(({ text }) => text);
  return (
    <svg
      viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
      role="img"
      aria-label={`Map of ${country?.name ?? 'the country'}${near.length ? `, by ${near.join(', ')}` : ''}`}
    >
      <path className="about-map-grid" d={view.grid} />
      <path className="about-map-shallow" d={outline} />
      <path className="about-map-shore" d={borders + outline} />
      <path className="about-map-land" d={land} />
      <path className="about-map-border" d={borders} />
      <path className="about-map-country" d={fill} />
      <path className="about-map-outline" d={outline} />
      {written.neighbours.map(({ text, x, y }) => (
        <text key={text} className="about-map-neighbour" x={x} y={y}>
          {text}
        </text>
      ))}
      {seas.map(({ name, at }) => {
        const [x, y] = view.place(at);
        return (
          <text key={name} className="about-map-sea" x={x} y={y}>
            {name}
          </text>
        );
      })}
      {mark && (
        <>
          <path className="about-map-cross" d={`M${mark.x - 7} ${mark.y - 7}l14 14m0-14l-14 14`} />
          <Name {...mark} className="about-map-landmark" />
        </>
      )}
      {city && (
        <>
          <circle className="about-map-dot" cx={city.x} cy={city.y} r={6.5} />
          <Name {...city} />
        </>
      )}
    </svg>
  );
}

function Name({
  name,
  x,
  y,
  left,
  className,
}: {
  name: string;
  x: number;
  y: number;
  left: boolean;
  className?: string;
}) {
  return (
    <text
      className={className}
      x={x + (left ? -BESIDE : BESIDE)}
      y={y + 9}
      textAnchor={left ? 'end' : 'start'}
    >
      {name}
    </text>
  );
}

type Detail = Map<string, DetailFeature>;

/**
 * The finer shapes of a small country and of what is seen round it, all at once, as borders of
 * two kinds don't meet. Where one can't be had, the map's own shape does.
 */
function useDetail(
  countryId: string,
  drawn: { view: CountryView; others: readonly { id: string }[] } | null,
): Detail | null {
  const [loaded, setLoaded] = useState<{ of: typeof drawn; detail: Detail } | null>(null);
  useEffect(() => {
    if (!drawn || drawn.view.km >= DETAIL_KM) return;
    let current = true;
    const { boxes } = drawn.view;
    const finer = (id: string, within?: typeof boxes) =>
      countryDetail(id, undefined, within).catch(() => null);
    Promise.all([finer(countryId), ...drawn.others.map(({ id }) => finer(id, boxes))]).then(
      ([own, ...others]) => {
        if (!current || !own) return;
        const found = [own, ...others].flatMap((shape) => shape ?? []);
        setLoaded({ of: drawn, detail: new Map(found.map((shape) => [shape.id, shape])) });
      },
    );
    return () => {
      current = false;
    };
  }, [countryId, drawn]);
  return loaded && loaded.of === drawn ? loaded.detail : null;
}

export default AboutMap;
