import type { VoyageArrival } from '../voyage';
import ink from './bahamas-ink.webp';
import strip from './bahamas-strip.webp';
import picture from './bahamas.webp';
import scene from './board-sea.webp';
import stamp from './stamp-bahamas.webp';
import { TRIAL_PLAYERS } from './trialVoyage';

const DAY_MS = 86_400_000;

/** The next midnight in Central European time, when the day changes for everyone. */
function nextMidnight(now: number): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Oslo',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return now + DAY_MS - ((part('hour') * 60 + part('minute')) * 60 + part('second')) * 1000;
}

export function trialArrival(username: string | null, streak: number): VoyageArrival {
  const you = { username: username ?? 'You', score: 8, durationMs: 64_300, you: true };
  return {
    day: {
      date: '2027-01-07',
      countryId: 'BHS',
      name: 'The Bahamas',
      from: 13_220,
      // From where its colours begin in the sea.
      picture: { url: picture, from: 13_040, width: 2320 },
      ink: { url: ink, from: 12_960, width: 2400 },
      missed: false,
      stamp: { url: stamp, width: 46 },
    },
    end: 15_360,
    boat: 14_290,
    score: you.score,
    durationMs: you.durationMs,
    streak,
    nextAt: nextMidnight(Date.now()),
    board: [...TRIAL_PLAYERS.slice(0, 3), you, ...TRIAL_PLAYERS.slice(3)],
    scene,
    atlas: {
      frame: [-81.2, 20.3, -71.6, 27.9],
      labels: [
        { text: 'Florida', at: [-81.05, 26.6] },
        { text: 'Cuba', at: [-79.4, 21.55] },
        { text: 'Atlantic Ocean', at: [-75.6, 26.6], sea: true },
      ],
      landmark: { name: 'Pig Beach', at: [-76.46, 24.18] },
      description: 'Map: the Bahamas lie between Florida and Cuba',
      facts: [
        'About *700 islands*. People live on only 30 to 40 of them.',
        'It’s flat: the highest hill is *63 metres*.',
        'At *Pig Beach*, the pigs swim out to meet the boats.',
      ],
      strip,
    },
  };
}
