import countriesRaw from '../../../public/data/countries.json?raw';
import type { Country } from '../../data/types';
import { parseCountries } from '../../data/validate';
import { seededRng } from '../engine/random';
import { defaultRoundConfig } from '../engine/types';
import { buildChoiceQuestions, labelKey, pickOptions } from './choices';

function country(id: string, region: string, capital: string): Country {
  return {
    id,
    iso2: id.slice(0, 2),
    name: id,
    officialName: id,
    capitals: [capital],
    capitalPositions: [[0, 0]],
    region,
    subregion: '',
    unMember: true,
    independent: true,
    isCountry: true,
    area: 1,
    latlng: [0, 0],
  };
}

const europe = [
  country('NOR', 'Europe', 'Oslo'),
  country('SWE', 'Europe', 'Stockholm'),
  country('DNK', 'Europe', 'Copenhagen'),
  country('FIN', 'Europe', 'Helsinki'),
  country('ISL', 'Europe', 'Reykjavik'),
];
const americas = [
  country('JAM', 'Americas', 'Kingston'),
  country('CAN', 'Americas', 'Ottawa'),
  country('VCT', 'Americas', 'Kingstown'),
];
const oceania = [country('NFK', 'Oceania', 'Kingston'), country('FJI', 'Oceania', 'Suva')];
const all = [...europe, ...americas, ...oceania];
const byId = new Map(all.map((c) => [c.id, c]));
const settings = { candidates: all, labelOf: (c: Country) => c.capitals[0] };
const labelsOf = (ids: readonly string[]) => ids.map((id) => byId.get(id)!.capitals[0]);

describe('labelKey', () => {
  it('ignores case, accents, spaces and punctuation', () => {
    expect(labelKey('George Town')).toBe(labelKey('Georgetown'));
    expect(labelKey(' São Tomé ')).toBe(labelKey('Sao Tome'));
    expect(labelKey("N'Djamena")).toBe(labelKey('Ndjamena'));
    expect(labelKey('Port-au-Prince')).toBe(labelKey('Port au Prince'));
  });

  it('keeps names apart that differ in letters', () => {
    expect(labelKey('Kingston')).not.toBe(labelKey('Kingstown'));
    expect(labelKey('Niger')).not.toBe(labelKey('Nigeria'));
  });
});

describe('pickOptions', () => {
  it('gives the target and three others from its region, all different', () => {
    for (let seed = 0; seed < 50; seed++) {
      const options = pickOptions(byId.get('NOR')!, settings, seededRng(seed));
      expect(options).toHaveLength(4);
      expect(options).toContain('NOR');
      expect(new Set(options).size).toBe(4);
      for (const id of options) expect(byId.get(id)!.region).toBe('Europe');
    }
  });

  it('puts the right answer in different places', () => {
    const positions = new Set(
      Array.from({ length: 50 }, (_, seed) =>
        pickOptions(byId.get('NOR')!, settings, seededRng(seed)).indexOf('NOR'),
      ),
    );
    expect(positions).toEqual(new Set([0, 1, 2, 3]));
  });

  it('fills up from other regions when the region is too small', () => {
    for (let seed = 0; seed < 50; seed++) {
      const options = pickOptions(byId.get('CAN')!, settings, seededRng(seed));
      expect(options).toHaveLength(4);
      // Both other Americas countries come first, then one from elsewhere.
      expect(options).toEqual(expect.arrayContaining(['CAN', 'JAM', 'VCT']));
    }
  });

  it('never shows the same label twice (Kingston is Jamaica and Norfolk Island)', () => {
    for (let seed = 0; seed < 200; seed++) {
      for (const target of ['JAM', 'NFK', 'FJI']) {
        const labels = labelsOf(pickOptions(byId.get(target)!, settings, seededRng(seed)));
        expect(new Set(labels).size, `${target} seed ${seed}: ${labels.join()}`).toBe(
          labels.length,
        );
      }
    }
  });

  it('compares labels ignoring case and spaces', () => {
    const candidates = [country('AAA', 'X', 'Alpha'), country('BBB', 'X', ' alpha ')];
    const options = pickOptions(candidates[0], { ...settings, candidates }, seededRng(1));
    expect(options).toEqual(['AAA']);
  });

  it('never offers George Town and Georgetown together', () => {
    const candidates = [
      country('GUY', 'Americas', 'Georgetown'),
      country('CYM', 'Americas', 'George Town'),
    ];
    for (let seed = 0; seed < 10; seed++) {
      expect(pickOptions(candidates[0], { ...settings, candidates }, seededRng(seed))).toEqual([
        'GUY',
      ]);
    }
  });

  it('never puts two conflicting countries in the same question', () => {
    // Sweden conflicts with Denmark, e.g. two flags that look the same.
    const conflicts = (a: Country, b: Country) => [a.id, b.id].sort().join() === 'DNK,SWE';
    for (let seed = 0; seed < 100; seed++) {
      for (const target of ['NOR', 'SWE', 'DNK']) {
        const options = pickOptions(byId.get(target)!, { ...settings, conflicts }, seededRng(seed));
        expect(options).toHaveLength(4);
        expect(options.includes('SWE') && options.includes('DNK'), options.join()).toBe(false);
      }
    }
  });

  it('gives fewer options when there are not enough candidates', () => {
    const candidates = europe.slice(0, 2);
    const options = pickOptions(candidates[0], { ...settings, candidates }, seededRng(1));
    expect(options.sort()).toEqual(['NOR', 'SWE']);
  });

  it('can be asked for another number of options', () => {
    const options = pickOptions(byId.get('NOR')!, { ...settings, optionCount: 3 }, seededRng(1));
    expect(options).toHaveLength(3);
  });
});

describe('nearby options (ADR 0039), from the real data', () => {
  const places = parseCountries(JSON.parse(countriesRaw)).filter((c) => c.capitals.length > 0);
  const real = new Map(places.map((c) => [c.id, c]));
  const candidates = places.filter((c) => c.isCountry);
  /** How often each wrong option comes up for a country, in 300 questions. */
  const drawn = (id: string) => {
    const counts = new Map<string, number>();
    for (let seed = 0; seed < 300; seed++) {
      const options = pickOptions(real.get(id)!, { ...settings, candidates }, seededRng(seed));
      for (const option of options) {
        if (option !== id) counts.set(option, (counts.get(option) ?? 0) + 1);
      }
    }
    return counts;
  };

  it('takes neighbours and the same subregion, when there are enough', () => {
    const poland = real.get('POL')!;
    const counts = drawn('POL');
    for (const id of counts.keys()) {
      const near = poland.borders!.includes(id) || real.get(id)!.subregion === poland.subregion;
      expect(near, id).toBe(true);
    }
    // All of them come up, so the options vary.
    expect(counts.size).toBe(10);
  });

  it('draws a land neighbour more often than another nearby country', () => {
    const counts = drawn('POL');
    // Belarus borders Poland; Slovenia is only in the same subregion.
    expect(counts.get('BLR')!).toBeGreaterThan(counts.get('SVN')! * 1.2);
  });

  it('tops up with the closest countries where few are near', () => {
    // Moldova borders Romania and Ukraine; its subregion adds Belarus and Russia.
    const counts = drawn('MDA');
    expect([...counts.keys()].sort()).toEqual(['BGR', 'BLR', 'HUN', 'ROU', 'RUS', 'UKR']);
  });

  it('gives every country four options in its region', () => {
    for (const target of candidates) {
      const options = pickOptions(target, { ...settings, candidates }, seededRng(1));
      expect(options, target.id).toHaveLength(4);
      for (const id of options) expect(real.get(id)!.region, target.id).toBe(target.region);
    }
  });
});

describe('buildChoiceQuestions', () => {
  const config = { ...defaultRoundConfig('test', 'pick'), questionCount: 3 };

  it('asks about distinct countries from the pool, each with its own options', () => {
    const questions = buildChoiceQuestions(europe, config, seededRng(7), settings);
    expect(questions).toHaveLength(3);
    expect(new Set(questions.map((q) => q.targetId)).size).toBe(3);
    for (const q of questions) {
      expect(europe.map((c) => c.id)).toContain(q.targetId);
      expect(q.options).toContain(q.targetId);
      expect(q.options).toHaveLength(4);
    }
  });

  it('asks fewer questions when the pool is small', () => {
    expect(buildChoiceQuestions(oceania, config, seededRng(7), settings)).toHaveLength(2);
  });

  it('is repeatable with a seeded RNG', () => {
    expect(buildChoiceQuestions(all, config, seededRng(3), settings)).toEqual(
      buildChoiceQuestions(all, config, seededRng(3), settings),
    );
  });

  it('offers territories only in a round that has them (ADR 0039)', () => {
    const candidates = all.map((c) => ({ ...c, isCountry: c.id !== 'DNK' }));
    const offered = (territories: boolean) =>
      new Set(
        Array.from({ length: 30 }, (_, seed) =>
          buildChoiceQuestions([candidates[0]], { ...config, territories }, seededRng(seed), {
            ...settings,
            candidates,
          }).flatMap((q) => q.options ?? []),
        ).flat(),
      );
    expect(offered(false)).not.toContain('DNK');
    expect(offered(true)).toContain('DNK');
  });
});
