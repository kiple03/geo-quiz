/**
 * The cities of "Find the city" (ADR 0078), in `frontend/public/data/cities.json`: picked by hand,
 * placed and sized by Natural Earth. The build stops when one of them can't be for certain.
 */
import { geoContains, geoDistance } from 'd3-geo';
import type { MultiPolygon, Polygon } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import {
  parseCities,
  type City,
  type CityLevel,
  type LonLat,
} from '../frontend/src/data/cities.ts';
import type { Country } from '../frontend/src/data/types.ts';

/**
 * By region, level and country, as the game shows their names. Easy: famous cities and well-known
 * capitals; hard: the other capitals and big cities; extreme: smaller ones. A level needs ten in
 * every region. Left out on purpose: Hargeisa, as the map has Somaliland apart from Somalia.
 */
const CITIES: Record<string, Record<CityLevel, Record<string, string[]>>> = {
  Europe: {
    easy: {
      AUT: ['Vienna'],
      BEL: ['Brussels'],
      CZE: ['Prague'],
      DEU: ['Berlin', 'Munich'],
      DNK: ['Copenhagen'],
      ESP: ['Madrid', 'Barcelona'],
      FIN: ['Helsinki'],
      FRA: ['Paris'],
      GBR: ['London', 'Edinburgh'],
      GRC: ['Athens'],
      HUN: ['Budapest'],
      IRL: ['Dublin'],
      ISL: ['Reykjavík'],
      ITA: ['Rome', 'Milan'],
      NLD: ['Amsterdam'],
      NOR: ['Oslo'],
      POL: ['Warsaw'],
      PRT: ['Lisbon'],
      RUS: ['Moscow', 'St. Petersburg'],
      SWE: ['Stockholm'],
      UKR: ['Kyiv'],
    },
    hard: {
      ALB: ['Tirana'],
      BGR: ['Sofia'],
      BIH: ['Sarajevo'],
      BLR: ['Minsk'],
      CHE: ['Bern'],
      DEU: ['Hamburg', 'Cologne'],
      ESP: ['Seville', 'Valencia'],
      EST: ['Tallinn'],
      FRA: ['Marseille', 'Lyon'],
      GBR: ['Manchester', 'Glasgow'],
      GRC: ['Thessaloniki'],
      HRV: ['Zagreb'],
      ITA: ['Naples', 'Turin', 'Palermo'],
      LTU: ['Vilnius'],
      LVA: ['Riga'],
      MKD: ['Skopje'],
      NOR: ['Bergen', 'Trondheim'],
      POL: ['Kraków', 'Gdańsk'],
      PRT: ['Porto'],
      ROU: ['Bucharest'],
      RUS: ['Volgograd'],
      SRB: ['Belgrade'],
      SVK: ['Bratislava'],
      SVN: ['Ljubljana'],
      SWE: ['Gothenburg'],
      UKR: ['Odesa', 'Lviv'],
    },
    extreme: {
      AUT: ['Graz'],
      BGR: ['Varna'],
      BLR: ['Homyel'],
      CZE: ['Brno'],
      DEU: ['Leipzig'],
      DNK: ['Aarhus'],
      ESP: ['Bilbao', 'Zaragoza', 'Málaga'],
      EST: ['Tartu'],
      FIN: ['Oulu', 'Turku'],
      FRA: ['Bordeaux', 'Nantes', 'Strasbourg'],
      GBR: ['Belfast', 'Cardiff', 'Aberdeen'],
      HRV: ['Split'],
      HUN: ['Debrecen'],
      IRL: ['Cork'],
      ISL: ['Akureyri'],
      ITA: ['Bari', 'Cagliari', 'Genoa'],
      LTU: ['Kaunas'],
      NOR: ['Tromsø', 'Stavanger'],
      POL: ['Poznań', 'Łódź'],
      ROU: ['Cluj-Napoca'],
      RUS: ['Murmansk', 'Kaliningrad', 'Kazan'],
      SVK: ['Košice'],
      SWE: ['Umeå', 'Malmö'],
      UKR: ['Dnipro', 'Kharkiv'],
    },
  },
  Asia: {
    easy: {
      AFG: ['Kabul'],
      ARE: ['Dubai'],
      CHN: ['Beijing', 'Shanghai'],
      HKG: ['Hong Kong'],
      IDN: ['Jakarta'],
      IND: ['Delhi', 'Mumbai'],
      IRN: ['Tehran'],
      IRQ: ['Baghdad'],
      ISR: ['Jerusalem'],
      JPN: ['Tokyo', 'Osaka'],
      KOR: ['Seoul'],
      MYS: ['Kuala Lumpur'],
      NPL: ['Kathmandu'],
      PHL: ['Manila'],
      PRK: ['Pyongyang'],
      QAT: ['Doha'],
      SAU: ['Riyadh'],
      SGP: ['Singapore'],
      THA: ['Bangkok'],
      TUR: ['Istanbul', 'Ankara'],
      VNM: ['Hanoi', 'Ho Chi Minh City'],
    },
    hard: {
      ARM: ['Yerevan'],
      AZE: ['Baku'],
      BGD: ['Dhaka'],
      BTN: ['Thimphu'],
      CHN: ['Guangzhou', 'Chengdu', 'Wuhan', "Xi'an", 'Lhasa'],
      GEO: ['Tbilisi'],
      IDN: ['Surabaya'],
      IND: ['Kolkata', 'Chennai', 'Bangalore'],
      JOR: ['Amman'],
      JPN: ['Hiroshima', 'Sapporo'],
      KAZ: ['Almaty', 'Astana'],
      KGZ: ['Bishkek'],
      KHM: ['Phnom Penh'],
      KOR: ['Busan'],
      KWT: ['Kuwait City'],
      LAO: ['Vientiane'],
      LBN: ['Beirut'],
      LKA: ['Colombo'],
      MMR: ['Yangon'],
      MNG: ['Ulaanbaatar'],
      OMN: ['Muscat'],
      PAK: ['Karachi', 'Lahore', 'Islamabad'],
      SAU: ['Mecca'],
      SYR: ['Damascus'],
      TJK: ['Dushanbe'],
      TKM: ['Ashgabat'],
      TUR: ['Izmir'],
      TWN: ['Taipei'],
      UZB: ['Tashkent'],
      YEM: ['Sanaa'],
    },
    extreme: {
      AFG: ['Kandahar', 'Herat'],
      BGD: ['Chittagong'],
      CHN: ['Harbin', 'Ürümqi', 'Kunming', 'Chongqing', 'Qingdao', 'Hohhot'],
      GEO: ['Batumi'],
      IDN: ['Medan', 'Makassar'],
      IND: ['Hyderabad', 'Ahmedabad', 'Jaipur', 'Varanasi', 'Guwahati', 'Kochi'],
      IRN: ['Mashhad', 'Shiraz', 'Tabriz'],
      IRQ: ['Mosul', 'Basra'],
      JPN: ['Fukuoka', 'Sendai'],
      KGZ: ['Osh'],
      MMR: ['Mandalay'],
      MYS: ['Kuching'],
      OMN: ['Salalah'],
      PAK: ['Quetta', 'Peshawar'],
      PHL: ['Cebu', 'Davao'],
      SYR: ['Aleppo'],
      THA: ['Chiang Mai'],
      TUR: ['Trabzon', 'Antalya', 'Adana'],
      TWN: ['Kaohsiung'],
      UZB: ['Samarkand'],
      VNM: ['Da Nang'],
      YEM: ['Aden'],
    },
  },
  Africa: {
    easy: {
      COD: ['Kinshasa'],
      DZA: ['Algiers'],
      EGY: ['Cairo', 'Alexandria'],
      ETH: ['Addis Ababa'],
      GHA: ['Accra'],
      KEN: ['Nairobi'],
      LBY: ['Tripoli'],
      MAR: ['Casablanca', 'Marrakesh'],
      MDG: ['Antananarivo'],
      MLI: ['Timbuktu'],
      NGA: ['Lagos'],
      SDN: ['Khartoum'],
      SEN: ['Dakar'],
      SOM: ['Mogadishu'],
      TUN: ['Tunis'],
      TZA: ['Dar es Salaam'],
      UGA: ['Kampala'],
      ZAF: ['Cape Town', 'Johannesburg', 'Durban', 'Pretoria'],
      ZWE: ['Harare'],
    },
    hard: {
      AGO: ['Luanda'],
      BEN: ['Cotonou'],
      BFA: ['Ouagadougou'],
      BWA: ['Gaborone'],
      CAF: ['Bangui'],
      CIV: ['Abidjan'],
      CMR: ['Yaoundé'],
      COG: ['Brazzaville'],
      DJI: ['Djibouti'],
      ERI: ['Asmara'],
      GAB: ['Libreville'],
      GIN: ['Conakry'],
      KEN: ['Mombasa'],
      LBR: ['Monrovia'],
      LBY: ['Benghazi'],
      MAR: ['Rabat'],
      MLI: ['Bamako'],
      MOZ: ['Maputo'],
      MRT: ['Nouakchott'],
      MUS: ['Port Louis'],
      MWI: ['Lilongwe'],
      NAM: ['Windhoek'],
      NER: ['Niamey'],
      NGA: ['Abuja', 'Kano'],
      RWA: ['Kigali'],
      SLE: ['Freetown'],
      SSD: ['Juba'],
      TCD: ["N'Djamena"],
      TGO: ['Lomé'],
      TZA: ['Dodoma'],
      ZMB: ['Lusaka'],
    },
    extreme: {
      AGO: ['Huambo'],
      BFA: ['Bobo Dioulasso'],
      CMR: ['Douala'],
      COD: ['Lubumbashi', 'Kisangani', 'Goma'],
      COG: ['Pointe-Noire'],
      DZA: ['Oran', 'Constantine', 'Tamanrasset'],
      EGY: ['Aswan', 'Luxor'],
      ETH: ['Dire Dawa'],
      GHA: ['Kumasi', 'Tamale'],
      KEN: ['Kisumu'],
      MAR: ['Fez', 'Tangier', 'Agadir'],
      MDG: ['Toamasina'],
      MOZ: ['Beira', 'Nampula'],
      MWI: ['Blantyre'],
      NAM: ['Walvis Bay'],
      NER: ['Agadez'],
      NGA: ['Ibadan', 'Port Harcourt', 'Maiduguri'],
      SDN: ['Port Sudan'],
      SOM: ['Kismaayo'],
      TUN: ['Sfax'],
      TZA: ['Mwanza', 'Zanzibar'],
      ZAF: ['Gqeberha (Port Elizabeth)', 'Bloemfontein'],
      ZMB: ['Ndola', 'Livingstone'],
      ZWE: ['Bulawayo'],
    },
  },
  Americas: {
    easy: {
      ARG: ['Buenos Aires'],
      BOL: ['La Paz'],
      BRA: ['Rio de Janeiro', 'São Paulo', 'Brasília'],
      CAN: ['Toronto', 'Vancouver', 'Montreal'],
      CHL: ['Santiago'],
      COL: ['Bogotá'],
      CUB: ['Havana'],
      ECU: ['Quito'],
      MEX: ['Mexico City'],
      PAN: ['Panama City'],
      PER: ['Lima'],
      USA: [
        'New York',
        'Los Angeles',
        'Chicago',
        'San Francisco',
        'Miami',
        'Washington, D.C.',
        'Las Vegas',
        'Seattle',
        'Boston',
        'New Orleans',
        'Honolulu',
      ],
      VEN: ['Caracas'],
    },
    hard: {
      ARG: ['Córdoba', 'Ushuaia'],
      BHS: ['Nassau'],
      BRA: ['Salvador', 'Manaus', 'Recife'],
      CAN: ['Ottawa', 'Calgary', 'Quebec City'],
      COL: ['Medellín', 'Cali'],
      CRI: ['San José'],
      DOM: ['Santo Domingo'],
      ECU: ['Guayaquil'],
      GRL: ['Nuuk'],
      GTM: ['Guatemala City'],
      GUY: ['Georgetown'],
      HND: ['Tegucigalpa'],
      HTI: ['Port-au-Prince'],
      JAM: ['Kingston'],
      MEX: ['Guadalajara', 'Monterrey', 'Tijuana'],
      NIC: ['Managua'],
      PER: ['Cusco'],
      PRY: ['Asunción'],
      SLV: ['San Salvador'],
      SUR: ['Paramaribo'],
      URY: ['Montevideo'],
      USA: [
        'Dallas',
        'Houston',
        'Denver',
        'Atlanta',
        'Detroit',
        'Philadelphia',
        'Phoenix',
        'Minneapolis',
        'Salt Lake City',
        'Anchorage',
      ],
    },
    extreme: {
      ARG: ['Mendoza', 'Rosario', 'Salta', 'Bariloche'],
      BLZ: ['Belmopan'],
      BOL: ['Santa Cruz de la Sierra'],
      BRA: ['Belém', 'Fortaleza', 'Porto Alegre', 'Curitiba', 'Cuiabá'],
      CAN: [
        'Winnipeg',
        'Halifax',
        'Edmonton',
        'Regina',
        'Whitehorse',
        'Yellowknife',
        'Iqaluit',
        "St. John's",
      ],
      CHL: ['Antofagasta', 'Punta Arenas', 'Concepción'],
      COL: ['Cartagena'],
      CUB: ['Santiago de Cuba'],
      ECU: ['Cuenca'],
      HND: ['San Pedro Sula'],
      MEX: ['Mérida', 'Oaxaca', 'Chihuahua'],
      PER: ['Iquitos', 'Arequipa', 'Trujillo'],
      USA: [
        'Boise',
        'Omaha',
        'Memphis',
        'Nashville',
        'Kansas City',
        'Pittsburgh',
        'Albuquerque',
        'El Paso',
        'Fairbanks',
        'Portland',
        'Charlotte',
      ],
      VEN: ['Maracaibo'],
    },
  },
  Oceania: {
    easy: {
      AUS: ['Sydney', 'Melbourne', 'Brisbane', 'Perth', 'Adelaide', 'Canberra', 'Darwin', 'Hobart'],
      FJI: ['Suva'],
      NZL: ['Auckland', 'Wellington', 'Christchurch'],
      PNG: ['Port Moresby'],
    },
    hard: {
      AUS: ['Alice Springs', 'Cairns', 'Gold Coast', 'Newcastle', 'Townsville'],
      KIR: ['Tarawa'],
      MHL: ['Majuro'],
      NCL: ['Nouméa'],
      NZL: ['Dunedin', 'Hamilton', 'Queenstown'],
      PYF: ['Papeete'],
      SLB: ['Honiara'],
      TON: ["Nuku'alofa"],
      TUV: ['Funafuti'],
      VUT: ['Port Vila'],
      WSM: ['Apia'],
    },
    extreme: {
      AUS: [
        'Broome',
        'Kalgoorlie',
        'Geraldton',
        'Mount Isa',
        'Rockhampton',
        'Ballarat',
        'Launceston',
        'Wagga Wagga',
        'Bundaberg',
        'Broken Hill',
        'Albany',
        'Katherine',
      ],
      FJI: ['Lautoka'],
      FSM: ['Palikir'],
      NZL: ['Napier', 'Invercargill', 'Nelson', 'Tauranga'],
      PLW: ['Koror'],
      PNG: ['Lae', 'Mount Hagen', 'Rabaul'],
    },
  },
};

/** Those the source has under another name. */
const NAMES_IN_SOURCE: Record<string, string> = {
  Aarhus: 'Århus',
  Bogotá: 'Bogota',
  Gothenburg: 'Göteborg',
  'Gqeberha (Port Elizabeth)': 'Port Elizabeth',
  'Guatemala City': 'Guatemala',
  'Kuwait City': 'Kuwait',
  Lomé: 'Lome',
  Mecca: 'Makkah',
  Montreal: 'Montréal',
  "N'Djamena": 'Ndjamena',
  Nouméa: 'Noumea',
  "Nuku'alofa": 'Nukualofa',
  Odesa: 'Odessa',
  'Quebec City': 'Québec',
  'Santa Cruz de la Sierra': 'Santa Cruz',
  "Xi'an": 'Xian',
  Yangon: 'Rangoon',
  Yaoundé: 'Yaounde',
};

/**
 * Radii set by hand, km: the source has no area for these cities, or one that doesn't fit the city
 * (Varanasi's would be 49 km, Manila's 5). From the area of the city proper or its built-up part.
 */
const RADIUS_KM: Record<string, number> = {
  Blantyre: 9,
  Chengdu: 20,
  Chittagong: 10,
  Funafuti: 3,
  Goma: 6,
  Iqaluit: 3,
  Jaipur: 12,
  Kano: 12,
  Kochi: 12,
  Koror: 3,
  Lilongwe: 11,
  Makassar: 10,
  Manila: 14,
  Mumbai: 14,
  Napier: 4,
  Nuuk: 3,
  Peshawar: 9,
  'Rio de Janeiro': 18,
  'Santa Cruz de la Sierra': 12,
  Varanasi: 7,
  "Xi'an": 16,
};
/** The smallest is about what a finger can hit when zoomed in; the largest merge with others. */
const LEAST_RADIUS_KM = 3;
const MOST_RADIUS_KM = 30;

/** The radius of a circle as large as the city's built-up area. */
function radiusOf(name: string, areaKm2: number | undefined): number | undefined {
  if (RADIUS_KM[name] !== undefined) return RADIUS_KM[name];
  if (!areaKm2 || areaKm2 <= 0) return undefined;
  const radius = Math.round(Math.sqrt(areaKm2 / Math.PI));
  return Math.max(LEAST_RADIUS_KM, Math.min(MOST_RADIUS_KM, radius));
}

type Shape = Polygon | MultiPolygon;

/** The least cities of a level in a region: a round's worth. */
const ROUND = 10;

interface Place {
  ne_id: number;
  name: string;
  nameascii: string;
  namealt: string | null;
  ls_name: string | null;
  adm0_a3: string;
  sov_a3: string;
  pop_max: number;
  longitude: number;
  latitude: number;
}

const plain = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’.]/g, '')
    .replace(/ł/gi, 'l')
    .replace(/ø/gi, 'o')
    .toLowerCase()
    .trim();

/** How far from its country's finest coast a city may be: a harbour may lie in the sea. */
const OFF_COAST_KM = 25;
const EARTH_RADIUS_KM = 6371;

function isNear(shape: Shape | undefined, at: LonLat): boolean {
  const near = (value: unknown): boolean => {
    if (!Array.isArray(value)) return false;
    if (typeof value[0] !== 'number') return value.some(near);
    return geoDistance(value as LonLat, at) * EARTH_RADIUS_KM < OFF_COAST_KM;
  };
  return near(shape?.coordinates);
}

/**
 * @param fullPlaces the same places with all that is known of them: `places` has no areas
 * @param idInSource the ids of countries that have another code in the source, by that code
 * @param worldTopoJson the map
 * @param finest the countries' shapes at their finest: the map leaves out small islands (Nassau's)
 */
export function buildCities(
  countries: readonly Country[],
  places: { features: readonly { properties: Record<string, unknown> }[] },
  fullPlaces: { features: readonly { properties: Record<string, unknown> }[] },
  idInSource: Record<string, string>,
  worldTopoJson: string,
  finest: ReadonlyMap<string, Shape>,
): string {
  const errors: string[] = [];
  const all = places.features.map(({ properties }) => {
    const place = properties as unknown as Place;
    const names = [place.name, place.nameascii, place.namealt, place.ls_name]
      .flatMap((n) => (n ?? '').split('|'))
      .filter(Boolean)
      .map(plain);
    return { place, names: new Set(names), country: idInSource[place.adm0_a3] ?? place.adm0_a3 };
  });
  // The least of the source's two areas: the other one runs into the cities nearby.
  const areaOf = new Map(
    fullPlaces.features.map(({ properties: p }) => [p.NE_ID, p.MIN_AREAKM as number]),
  );
  const unused = new Set(Object.keys(RADIUS_KM));
  const world = JSON.parse(worldTopoJson) as Topology<{ world: GeometryCollection }>;
  const shapes = new Map(
    feature(world, world.objects.world).features.map((shape) => [String(shape.id), shape]),
  );
  const regionOf = new Map(countries.map(({ id, region }) => [id, region]));
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const cities: City[] = [];
  for (const [region, levels] of Object.entries(CITIES)) {
    for (const [level, byCountry] of Object.entries(levels)) {
      const before = cities.length;
      for (const [country, names] of Object.entries(byCountry)) {
        if (regionOf.get(country) !== region) errors.push(`${country} is not in ${region}`);
        for (const name of names) {
          const wanted = plain(NAMES_IN_SOURCE[name] ?? name);
          // The largest of its name there.
          const found = all
            .filter(
              (p) => p.names.has(wanted) && (p.country === country || p.place.sov_a3 === country),
            )
            .sort((a, b) => b.place.pop_max - a.place.pop_max)[0]?.place;
          if (!found) {
            errors.push(`${name} (${country}) is not in the source`);
            continue;
          }
          const at: LonLat = [round(found.longitude), round(found.latitude)];
          const shape = shapes.get(country);
          if (!(shape && geoContains(shape, at)) && !isNear(finest.get(country), at)) {
            errors.push(`${name} [${at}] is not in ${country}`);
          }
          const radius = radiusOf(name, areaOf.get(found.ne_id));
          unused.delete(name);
          if (radius === undefined) {
            errors.push(`${name} (${country}) has no area in the source: set it in RADIUS_KM`);
            continue;
          }
          cities.push({ name, country, level: level as CityLevel, at, radius });
        }
      }
      if (cities.length - before < ROUND) errors.push(`${region}, ${level}: under ${ROUND} cities`);
    }
  }
  for (const name of unused) errors.push(`${name} in RADIUS_KM is not a city of the game`);
  if (errors.length > 0) throw new Error(`Cities failed:\n  ${errors.join('\n  ')}`);
  // The game's own check: known countries, no name twice.
  const known = new Set(regionOf.keys());
  if (parseCities(cities).some(({ country }) => !known.has(country))) {
    throw new Error('Cities failed: unknown country');
  }
  return `[\n${cities.map((city) => JSON.stringify(city)).join(',\n')}\n]\n`;
}
