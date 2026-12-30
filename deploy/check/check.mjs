// Tries the built site as a player gets it (ADR 0072), on the copy that start.sh starts:
//   npm ci && npm run check        (CHROME=<path> for another browser than the installed Chrome)
// 1. In a browser: opens the pages, logged out and in, registers, plays and saves a round. Any
//    error in the page, blocked file or failed request fails the check.
// 2. Asks every address that reads something more often than the backend has database connections:
//    one that keeps them would take the site down (27 December 2026).
import { readFileSync, readdirSync } from 'node:fs';
import { request } from 'node:https';
import { chromium } from 'playwright-core';

const SITE = 'https://localhost';
/** Another name each time, so that the check can be run again on the same copy. */
const PLAYER = { username: `check-${Date.now() % 1e9}`, password: 'a-long-word-for-the-check' };
/** More than the 10 connections of the backend's pool. */
const TIMES = 15;

const PAGES = [
  '/',
  '/games/map-click',
  '/games/flag-pick',
  '/games/outline-name',
  '/games/fill-the-map',
  '/games/states-and-counties',
  '/games/a-to-z',
  '/games/find-the-city',
  '/games/overland',
  '/play/map-click',
  '/play/capital?answer=type',
  '/play/flag-name',
  '/play/outline-pick',
  '/play/fill-the-map?region=europe',
  '/play/states-and-counties',
  '/play/a-to-z?letter=S',
  '/play/find-the-city',
  '/play/overland',
  '/leaderboard',
  '/leaderboard/map-click',
  '/leaderboard/fill-the-map',
  '/leaderboard/states-and-counties',
  '/voyage',
  '/play/voyage',
  '/settings',
  '/privacy',
  '/login',
  '/no-such-page',
];
const PAGES_LOGGED_IN = [
  '/',
  '/me',
  '/scores',
  '/scores/flag-pick',
  '/scores/fill-the-map',
  '/account',
  '/statistics',
  '/leaderboard/flag-pick',
  `/players/${PLAYER.username}`,
  '/voyage',
];

/**
 * Every GET address in the backend's controllers, with how to ask it so that it answers 200. A new
 * one must be added here: the check fails if it isn't.
 */
const ADDRESSES = {
  '/session': '',
  '/account': '',
  '/rounds/mine': '',
  '/rounds/mine/bests': '',
  '/fill-results/mine': '',
  '/fill-results/mine/bests': '',
  '/area-results/mine': '',
  '/area-results/mine/bests': '',
  '/letters/mine': '',
  '/cities/mine': '',
  '/overland/mine': '',
  '/progress/mine': '',
  '/players/{username}': '',
  '/leaderboards': '',
  '/leaderboards/{modeId}': '?method=pick',
  '/leaderboards/{modeId}/mine': '?method=pick',
  '/leaderboards/{modeId}/place': '?method=pick&score=9&durationMs=20000',
  '/leaderboards/fill-the-map': '',
  '/leaderboards/fill-the-map/mine': '',
  '/leaderboards/fill-the-map/place': '?found=100&durationMs=600000',
  '/leaderboards/states-and-counties': '?country=us',
  '/leaderboards/states-and-counties/place': '?country=us&found=40&durationMs=600000',
  // The admin's (start.sh makes it the first account); see `tryAddresses`.
  '/statistics': '',
  '/voyage': '',
  '/voyage/round': '',
  '/voyage/pictures/{name}': '',
};

const problems = [];

/** Watches everything that goes wrong in a page while `where` is on screen. */
function watch(page) {
  const seen = { where: '' };
  const note = (what) => problems.push(`${seen.where}: ${what}`);
  page.on('pageerror', (error) => note(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') note(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) note(`${response.status()} for ${response.url()}`);
  });
  return seen;
}

async function open(page, seen, path) {
  seen.where = path;
  await page.goto(SITE + path);
  await page.locator('h1').first().waitFor({ state: 'attached' });
  await page.waitForLoadState('networkidle');
  if (await page.getByRole('heading', { name: 'Run aground' }).count()) {
    problems.push(`${path}: shows the error page`);
  }
}

async function fillIn(page, button) {
  await page.getByLabel('Username').fill(PLAYER.username);
  await page.getByLabel('Password').fill(PLAYER.password);
  await page.locator('form').getByRole('button', { name: button }).click();
  await page.getByRole('button', { name: PLAYER.username }).waitFor();
  await page.waitForLoadState('networkidle');
}

/** Plays a round to its end, always the first answer, and waits until it is saved. */
async function playRound(page, seen) {
  await open(page, seen, '/play/flag-pick');
  seen.where = 'playing a round';
  const saved = page.waitForResponse(
    (response) => response.url() === `${SITE}/api/rounds` && response.request().method() === 'POST',
    // From the first question on, so longer than for one step.
    { timeout: 90_000 },
  );
  // Handled below; if the round gets stuck before that, its own error is the one to show.
  saved.catch(() => {});
  for (let question = 1; question <= 10; question++) {
    await page.getByText(`Question ${question} of 10`).first().waitFor({ state: 'attached' });
    // Slower than the fastest round that a leaderboard takes.
    await page.waitForTimeout(600);
    await page.locator('[data-autofocus]').click();
    await page.getByRole('button', { name: /^(Next|See)/ }).click();
  }
  const status = (await saved).status();
  if (status !== 201) problems.push(`Saving a round answered ${status}`);
  await page.waitForLoadState('networkidle');
}

/** Finishes the voyage's round of today, sent from the page as the game would. */
async function finishVoyage(page, seen) {
  seen.where = "finishing the voyage's round";
  const status = await page.evaluate(async () => {
    const { date, questions } = await (await fetch('/api/voyage/round')).json();
    const start = Date.now() - 30_000;
    const at = (seconds) => new Date(start + seconds * 1000).toISOString();
    const answers = questions.map(({ targetId, method }, i) => ({
      targetId,
      answer: targetId,
      typed: method === 'type' ? 'as the player wrote it' : undefined,
      askedAt: at(2 * i),
      answeredAt: at(2 * i + 1),
    }));
    const token = document.cookie.match(/XSRF-TOKEN=([^;]+)/)[1];
    const response = await fetch('/api/voyage/round', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': token },
      body: JSON.stringify({ date, startedAt: at(0), finishedAt: at(20), answers }),
    });
    return response.status;
  });
  if (status !== 200) problems.push(`Finishing the voyage's round answered ${status}`);
}

async function tryPages() {
  const browser = await chromium.launch(
    process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' },
  );
  try {
    const context = await browser.newContext({ ignoreHTTPSErrors: true });
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    const seen = watch(page);

    for (const path of PAGES) await open(page, seen, path);
    await open(page, seen, '/register');
    await fillIn(page, 'Register');
    await playRound(page, seen);
    await finishVoyage(page, seen);
    for (const path of PAGES_LOGGED_IN) await open(page, seen, path);

    await context.clearCookies();
    await open(page, seen, '/login');
    await fillIn(page, 'Log in');
    return (await context.cookies()).map(({ name, value }) => `${name}=${value}`).join('; ');
  } finally {
    await browser.close();
  }
}

/** The answer's status, headers and body. `from` is an address of this machine: each has its own limits. */
function ask(path, from, cookie) {
  return new Promise((resolve, reject) => {
    request(
      SITE + path,
      { family: 4, localAddress: from, headers: { cookie }, rejectUnauthorized: false },
      (response) => {
        let body = '';
        response.on('data', (part) => (body += part));
        response.on('end', () =>
          resolve({ status: response.statusCode, headers: response.headers, body }),
        );
      },
    )
      .on('error', reject)
      .end();
  });
}

function addressesInTheCode() {
  const source = new URL('../../backend/src/main/java/', import.meta.url);
  return readdirSync(source, { recursive: true })
    .filter((file) => file.endsWith('Controller.java'))
    .flatMap((file) => [
      ...readFileSync(new URL(file, source), 'utf8').matchAll(/@GetMapping\("([^"]+)"/g),
    ])
    .map(([, address]) => address);
}

/** HTTP/3 stays off, and browsers are told to forget it (ADR 0083). */
async function tryProtocol() {
  const { headers } = await ask('/', '127.0.1.1', '');
  if (headers['alt-svc'] !== 'clear') problems.push(`/ has Alt-Svc "${headers['alt-svc']}"`);
}

async function tryAddresses(cookie) {
  const { body } = await ask('/api/voyage', '127.0.1.1', '');
  // The first in the answer: of a day that has been.
  const picture = body.match(/\/api\/voyage\/pictures\/([^"]+)/)?.[1];
  // On a second run on the same copy the player isn't the first account, so not the admin.
  const session = await ask('/api/session', '127.0.1.1', cookie);
  const { admin } = JSON.parse(session.body).user;
  let host = 1;
  for (const address of addressesInTheCode()) {
    if (!(address in ADDRESSES)) {
      problems.push(`GET /api${address} is new: add it to ADDRESSES in deploy/check/check.mjs`);
      continue;
    }
    const path = `/api${address}${ADDRESSES[address]}`
      .replace('{username}', PLAYER.username)
      .replace('{modeId}', 'flag-pick')
      .replace('{name}', picture);
    const expected = address === '/statistics' && !admin ? 404 : 200;
    host++;
    for (let time = 1; time <= TIMES; time++) {
      const { status } = await ask(path, `127.0.1.${host}`, cookie);
      if (status === expected) continue;
      problems.push(`${path} answered ${status} at request ${time} of ${TIMES}`);
      break;
    }
  }
  const { status } = await ask('/api/health', '127.0.1.1', '');
  if (status !== 200) problems.push(`/api/health answered ${status} in the end`);
}

try {
  await tryProtocol();
  await tryAddresses(await tryPages());
} catch (error) {
  // Got stuck: what went wrong before it is often the reason.
  problems.push(`Stopped: ${error.message}`);
}
if (problems.length > 0) {
  console.error(
    `The site has problems:\n${[...new Set(problems)].map((p) => `- ${p}`).join('\n')}`,
  );
  process.exit(1);
}
console.log('The pages, a saved round and every address work.');
