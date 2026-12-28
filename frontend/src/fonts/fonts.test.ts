import fontsCss from './fonts.css?raw';

/**
 * The font files have no weights and widths but those the pages use (ADR 0073). One that asks for
 * more would get the nearest there is, without a word: this fails instead. Then widen the ranges
 * in trim.py and fonts.css, or choose another weight.
 */
const styles = import.meta.glob<string>(['../**/*.css', '!./fonts.css'], {
  query: '?raw',
  import: 'default',
  eager: true,
});
// Letters drawn on a canvas, or set by React.
const scripts = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Every rule without a rule inside it: its declarations, with the file it is in. */
const rules = Object.entries(styles).flatMap(([file, css]) =>
  [...css.replace(/\/\*.*?\*\//gs, '').matchAll(/\{([^{}]*)/g)].map(([, body]) => ({ file, body })),
);
const valuesOf = (property: string) =>
  rules.flatMap(({ file, body }) =>
    [...body.matchAll(new RegExp(`(?:^|[;\\s])${property}:\\s*([^;]+)`, 'g'))].map(([, value]) => ({
      file,
      value: value.trim(),
    })),
  );
const within = (value: string, [from, to]: number[]) =>
  parseFloat(value) >= from && parseFloat(value) <= to;

const WEIGHTS = [400, 900];
const WIDTHS = [100, 125];

describe('the trimmed fonts', () => {
  it('say the same ranges for every alphabet, or letters fall back to another font', () => {
    const faces = fontsCss.split('@font-face').slice(1);
    const ranges = (family: string, style: string) => [
      ...new Set(
        faces
          .filter((face) => face.includes(`'${family}`) && face.includes(`font-style: ${style}`))
          .map((face) => /font-weight: (.*?);\s*font-stretch: (.*?);/.exec(face)!.slice(1).join()),
      ),
    ];
    expect(ranges('Archivo', 'normal')).toEqual(['400 900,100% 125%']);
    expect(ranges('Roboto Serif', 'normal')).toEqual(['400 900,100% 150%']);
    expect(ranges('Roboto Serif', 'italic')).toEqual(['400 900,100%']);
  });

  it('have every weight the pages ask for', () => {
    const asked = [
      ...valuesOf('(?:font|--[\\w-]*)-weight'),
      // `font: italic 700 1rem/1.2 …`: the weight is the whole number with no unit.
      ...valuesOf('font').flatMap(({ file, value }) =>
        value === 'inherit' ? [] : [{ file, value: /(?:^|\s)(\d+)\s/.exec(value)?.[1] ?? '400' }],
      ),
      ...Object.entries(scripts).flatMap(([file, code]) => [
        ...[...code.matchAll(/\.font = `(?:italic )?(\d+) /g)].map(([, value]) => ({
          file,
          value,
        })),
        ...[...code.matchAll(/fontWeight[:=]\s*["'{]*([\w]+)/g)].map(([, value]) => ({
          file,
          value,
        })),
      ]),
    ];
    expect(asked.length).toBeGreaterThan(100);
    const known = /^(inherit|normal|bold|var\(--[\w-]+\))$/;
    expect(asked.filter(({ value }) => !known.test(value) && !within(value, WEIGHTS))).toEqual([]);
  });

  it('have every width the pages ask for', () => {
    // 135 % is the lettering's, which only Roboto Serif has.
    const asked = valuesOf('(?:font|--[\\w-]*)-stretch');
    expect(asked.length).toBeGreaterThan(20);
    const known = /^(inherit|normal|var\(--[\w-]+\))$/;
    const widest = [WIDTHS[0], 150];
    expect(asked.filter(({ value }) => !known.test(value) && !within(value, widest))).toEqual([]);
  });

  it('are asked for no wide italic', () => {
    const wide = rules.filter(
      ({ body }) => /italic/.test(body) && /font-stretch: (?!100%|normal)/.test(body),
    );
    expect(wide).toEqual([]);
  });
});
