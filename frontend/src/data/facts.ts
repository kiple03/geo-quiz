/**
 * What a country's page tells about it: one file per country in public/data/facts/, made by
 * data/build.ts from the hand-kept data/facts.json. A missing key: nothing is known or it
 * doesn't apply, and its row is left out. Words between asterisks are stressed.
 */
export interface CountryFacts {
  know: string[];
  /** `compare`: the country to draw behind it; null for the very smallest. */
  area: { km2: number; compare: string | null; text: string };
  peak: { name: string; m: number };
  landscape: string;
  weather: string;
  /** Left out without a coast. */
  coastKm?: number;
  coastNote?: string;
  /** Where its name and its capital's come from. */
  names?: string[];
  people: number;
  peopleRank: string;
  halfYoungerThan?: number;
  lifeExpectancy?: number;
  languages: string;
  religion?: string;
  /** The biggest, with how many live there; or only the capital's number is known. */
  cities?: [name: string, people: number][];
  capitalPeople?: [name: string, people: number];
  /** The capital's, e.g. "Africa/Nairobi". */
  timeZone: string;
  flag?: string;
  independent?: string;
  nationalDay?: string;
  symbol?: string;
  money: string;
  farms?: string[];
  sells?: string[];
  heritage?: { count: number; among: string[] };
}

/** Checks what the page can't do without; throws if it isn't there. */
export function parseFacts(data: unknown): CountryFacts {
  const facts = data as Partial<CountryFacts> | null;
  if (
    !Array.isArray(facts?.know) ||
    typeof facts.area?.km2 !== 'number' ||
    typeof facts.peak?.m !== 'number' ||
    typeof facts.people !== 'number' ||
    typeof facts.timeZone !== 'string'
  ) {
    throw new Error('Unexpected facts about a country');
  }
  return facts as CountryFacts;
}
