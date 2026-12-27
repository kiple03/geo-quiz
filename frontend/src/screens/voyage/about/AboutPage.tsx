import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { factsLoader } from '../../../data/countryFacts';
import type { CountryFacts } from '../../../data/facts';
import { hasFlagImage } from '../../../data/flags';
import { useGameData } from '../../../data/gameDataContext';
import { requireDataset, type GameData } from '../../../data/load';
import type { CountryPlaces, VoyageDay } from '../../../data/voyage';
import { FlagImage } from '../../../flags/CountryFlag';
import AboutMap from './AboutMap';
import './AboutPage.css';
import { sizeOver, worldLands } from './countryView';
import { ClockFace, Peak, SizeOver } from './pictures';
import {
  asLine,
  asSentence,
  besideHeight,
  formatArea,
  formatNumber,
  formatPeople,
  inWords,
  localTime,
  upper,
} from './words';

interface AboutPageProps {
  ref: RefObject<HTMLDialogElement | null>;
  day: VoyageDay;
  places: CountryPlaces;
  /** The middle of the day's picture, on the painting. */
  middle: number;
  /** How often it was opened. */
  visits: number;
}

/** What "About the Bahamas" opens: the country's page in an atlas, one long sheet. */
function AboutPage({ ref, day, places, middle, visits }: AboutPageProps) {
  const { countryId, name, picture } = day;
  const game = useGameData(['world']);
  const data = game.status === 'ready' ? game.data : null;
  const facts = useFacts(countryId, visits);
  const seen = useRef(visits);
  useEffect(() => {
    if (seen.current === visits) return;
    seen.current = visits;
    if (game.status === 'error') game.retry();
  }, [visits, game]);
  const capital = data?.countriesById.get(countryId)?.capitals[0];
  const across = Math.round(((middle - picture.from) / picture.width) * 100);
  return (
    <dialog
      ref={ref}
      className="about-page"
      aria-labelledby="about-page-title"
      // Outside the page, on the shade.
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <button
        type="button"
        className="about-page-close"
        aria-label="Close"
        onClick={() => ref.current?.close()}
      >
        ×
      </button>
      {/* Can be focused, so that the keyboard scrolls it. */}
      <div
        className="about-page-sheet"
        tabIndex={0}
        role="group"
        aria-labelledby="about-page-title"
      >
        <div
          className="about-page-frame about-page-painting"
          style={{
            backgroundImage: `url("${picture.url}")`,
            backgroundPosition: `${across}% 85%`,
          }}
        />
        <div className="about-page-head">
          <FlagImage id={countryId} />
          <div>
            <h2 id="about-page-title">{name}</h2>
            <p>{capital ? `Capital: ${capital}` : '\u00a0'}</p>
          </div>
        </div>
        <div className="about-page-frame about-page-map">
          {data && <AboutMap data={data} countryId={countryId} places={places} />}
        </div>
        {(facts === 'failed' || game.status === 'error') && (
          <p role="alert">The facts can’t be shown right now. Try again in a moment.</p>
        )}
        {data && facts && facts !== 'failed' && (
          <Facts data={data} day={day} capital={capital} facts={facts} />
        )}
      </div>
    </dialog>
  );
}

/**
 * The facts about the country; only once it is known, as this page is. If they couldn't be had,
 * they are asked for again on the next visit.
 */
function useFacts(countryId: string, visits: number): CountryFacts | 'failed' | null {
  const [loaded, setLoaded] = useState<{ id: string; facts: CountryFacts | 'failed' } | null>(null);
  const had = useRef<string>(undefined);
  useEffect(() => {
    if (had.current === countryId) return;
    let current = true;
    const show = (facts: CountryFacts | 'failed') => {
      if (!current) return;
      if (facts !== 'failed') had.current = countryId;
      setLoaded({ id: countryId, facts });
    };
    factsLoader.country(countryId).then(show, () => show('failed'));
    return () => {
      current = false;
    };
  }, [countryId, visits]);
  return loaded?.id === countryId ? loaded.facts : null;
}

function useSizeOver(data: GameData, id: string, compare: string | null) {
  const world = requireDataset(data, 'world');
  return useMemo(() => {
    const all = worldLands(world);
    const of = (country: string | null) => ({
      lands: all.find((shape) => shape.id === country)?.lands ?? [],
      capital: data.countriesById.get(country ?? '')?.capitalPositions[0],
    });
    const [front, back] = [of(id), of(compare)];
    return front.lands.length && back.lands.length ? sizeOver(front, back) : null;
  }, [world, data, id, compare]);
}

function Facts({
  data,
  day: { countryId },
  capital,
  facts,
}: {
  data: GameData;
  day: VoyageDay;
  capital: string | undefined;
  facts: CountryFacts;
}) {
  const country = data.countriesById.get(countryId);
  const { area, peak, heritage, cities, capitalPeople, coastKm } = facts;
  const compared = area.compare && data.countriesById.get(area.compare)?.name;
  const over = useSizeOver(data, countryId, area.compare);
  const beside = besideHeight(peak.m);
  const neighbours = (country?.borders ?? [])
    .flatMap((id) => data.countriesById.get(id) ?? [])
    .sort((a, b) => a.name.localeCompare(b.name));
  const biggest = cities ?? (capitalPeople ? [capitalPeople] : []);
  return (
    <div className="about-page-facts">
      <Section title="Good to know">
        <Sentences of={facts.know} />
      </Section>
      <Section title="The land">
        <div className={over ? 'about-row' : 'about-lead'}>
          {over && <SizeOver {...over} />}
          <div>
            <b className="about-big">{formatArea(area.km2)}</b>
            <p>
              {asSentence(area.text)}
              {over && ` In grey: ${compared}.`}
            </p>
          </div>
        </div>
        <div className="about-row">
          <Peak m={peak.m} />
          <div>
            <b className="about-big">{formatNumber(peak.m)} m</b>
            <p>
              <b>{peak.name}</b>
              <br />
              {beside
                ? `The highest place in the country. ${beside.name} is ${formatNumber(beside.m)} m.`
                : 'The highest place in the world.'}
            </p>
          </div>
        </div>
        <Rows
          of={[
            ['Landscape', facts.landscape],
            ['Weather', facts.weather],
            [
              'Coastline',
              facts.coastNote ??
                (coastKm && `${formatNumber(coastKm < 10 ? coastKm : Math.round(coastKm))} km`),
            ],
          ]}
        />
      </Section>
      {neighbours.length > 0 && (
        <Section
          title={neighbours.length === 1 ? '1 neighbour' : `${neighbours.length} neighbours`}
        >
          <ul className="about-flags">
            {neighbours.map(({ id, name }) => (
              <li key={id}>
                {hasFlagImage(id) && <FlagImage id={id} />}
                {name}
              </li>
            ))}
          </ul>
        </Section>
      )}
      {heritage && (
        <Section title="Famous places">
          <b className="about-big">
            {heritage.count} {heritage.count === 1 ? 'place' : 'places'} on the World Heritage list
          </b>
          {heritage.among.length > 0 && (
            <p>
              {heritage.count > heritage.among.length
                ? `Among them ${inWords(heritage.among)}.`
                : asSentence(upper(inWords(heritage.among)))}
            </p>
          )}
        </Section>
      )}
      <Section title="The people">
        <div className="about-lead">
          <b className="about-big">{formatPeople(facts.people)} people</b>
          <p>{asSentence(facts.peopleRank)}</p>
        </div>
        <TimeNow timeZone={facts.timeZone} place={capital ?? 'the country'} />
        <Rows
          of={[
            [
              'Age',
              facts.halfYoungerThan &&
                `Half of the people are younger than ${facts.halfYoungerThan}`,
            ],
            ['Life expectancy', facts.lifeExpectancy && `${facts.lifeExpectancy} years`],
            ['Languages', facts.languages],
            ['Religion', facts.religion],
            [
              cities ? (cities.length === 1 ? 'Biggest city' : 'Biggest cities') : 'In the capital',
              biggest.length > 0 &&
                biggest.map(([city, people]) => (
                  <span key={city} className="about-line">
                    {cities ? `${city}, ${formatPeople(people)}` : `${formatPeople(people)} people`}
                  </span>
                )),
            ],
          ]}
        />
      </Section>
      {facts.names && (
        <Section title="Where the names come from">
          <Sentences of={facts.names} />
        </Section>
      )}
      {facts.flag && (
        <Section title="The flag">
          <div className="about-flag">
            <FlagImage id={countryId} />
            <p>{facts.flag}</p>
          </div>
        </Section>
      )}
      {(facts.independent ?? facts.nationalDay ?? facts.symbol) && (
        <Section title="History">
          <Rows
            of={[
              ['Independent', facts.independent],
              ['National day', facts.nationalDay],
              ['National symbol', facts.symbol],
            ]}
          />
        </Section>
      )}
      <Section title="Money and trade">
        <Rows
          of={[
            ['Money', facts.money],
            ['Farms grow', facts.farms && asLine(facts.farms)],
            ['Sells abroad', facts.sells && asLine(facts.sells)],
          ]}
        />
      </Section>
    </div>
  );
}

const MINUTE_MS = 60_000;

/** The clock goes on: the page is made with the results, and may be opened much later. */
function TimeNow({ timeZone, place }: { timeZone: string; place: string }) {
  const [minute, setMinute] = useState(() => Math.floor(Date.now() / MINUTE_MS));
  useEffect(() => {
    const timer = setInterval(() => setMinute(Math.floor(Date.now() / MINUTE_MS)), 1000);
    return () => clearInterval(timer);
  }, []);
  const time = localTime(timeZone, new Date(minute * MINUTE_MS));
  return (
    <div className="about-row">
      <ClockFace time={time} />
      <div>
        <b className="about-big">{time.text}</b>
        <p>
          The time in {place} now, {time.difference}
        </p>
      </div>
    </div>
  );
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h3>{title}</h3>
    {children}
  </section>
);

/** Sentences with the words between asterisks stressed. */
const Sentences = ({ of }: { of: readonly string[] }) => (
  <ul className="about-sentences">
    {of.map((sentence) => (
      <li key={sentence}>
        {sentence.split('*').map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}
      </li>
    ))}
  </ul>
);

/** What isn't known is left out. */
const Rows = ({ of }: { of: readonly (readonly [string, ReactNode])[] }) => (
  <dl>
    {of.map(
      ([term, value]) =>
        value && (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ),
    )}
  </dl>
);

export default AboutPage;
