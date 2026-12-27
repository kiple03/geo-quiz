/**
 * Picks the questions of the Daily voyage's days that have none yet (ADR 0068, docs/voyage.md):
 *
 *   node voyage-rounds.mjs <the voyage's folder>
 *
 * It changes only `questions` in its voyage.json. A day that has them keeps them, so run it
 * again whenever days are added; to pick a day anew, delete its `questions` first.
 */
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node voyage-rounds.mjs <the voyage’s folder>');
const file = path.resolve(dir, 'voyage.json');
const root = path.dirname(fileURLToPath(import.meta.url));

/** Not `Math.random`: a day to come must not be possible to work out from the days before. */
const random = () => randomBytes(6).readUIntBE(0, 6) / 2 ** 48;

// Vite reads the game's own code, so the rules for questions and options are written once.
const vite = await createServer({
  root,
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
});
try {
  const { pickVoyageRound } = await vite.ssrLoadModule('/src/game/voyage/pickRound.ts');
  const { createGameData } = await vite.ssrLoadModule('/src/data/load.ts');
  const { parseCountries } = await vite.ssrLoadModule('/src/data/validate.ts');
  const countries = parseCountries(
    JSON.parse(await readFile(path.join(root, 'public/data/countries.json'), 'utf8')),
  );
  const data = createGameData(countries);

  const voyage = JSON.parse(await readFile(file, 'utf8'));
  let picked = 0;
  voyage.days.forEach((day, i) => {
    if (day.questions) return;
    day.questions = pickVoyageRound(
      data,
      {
        countryId: day.countryId,
        stormy: Boolean(day.danger),
        before: voyage.days.slice(0, i).map(({ questions }) => questions),
      },
      random,
    );
    picked++;
  });
  if (picked > 0) await writeFile(file, `${JSON.stringify(voyage, null, 2)}\n`);
  console.log(`Picked the questions of ${picked} days; ${voyage.days.length} days in all.`);
} finally {
  await vite.close();
}
