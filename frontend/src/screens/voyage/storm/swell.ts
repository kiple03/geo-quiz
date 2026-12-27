/**
 * How the boat rides the storm's waves. The wave picture (`wave-front.webp`) goes round after
 * `WAVE_WIDTH` px of the painting; `CREST` is how far down in it the water begins, every 40 px.
 */
export const WAVE_WIDTH = 2400;
/** How long the waves take for one whole width. */
export const WAVE_MS = 25_200;
/** How far they are now, in rounds, on the page's clock. */
export const wavesNow = () => Number(document.timeline.currentTime ?? 0) / WAVE_MS;
const STEP = 40;
const CREST = [
  59, 71, 83, 92, 98, 100, 101, 100, 96, 82, 55, 26, 22, 40, 59, 75, 86, 92, 94, 94, 95, 97, 99, 98,
  95, 88, 81, 76, 73, 69, 65, 65, 73, 86, 97, 103, 104, 102, 92, 68, 45, 37, 38, 44, 53, 65, 78, 89,
  97, 100, 100, 97, 93, 92, 93, 94, 91, 81, 65, 55,
];
/** From the boat's calm waterline to where it lies in the wave picture's highest place. */
const DEPTH = -13;
const BOAT_HEIGHT = 139;

function crestAt(x: number): number {
  const at = (((x % WAVE_WIDTH) + WAVE_WIDTH) % WAVE_WIDTH) / STEP;
  const i = Math.floor(at);
  return CREST[i] + (CREST[(i + 1) % CREST.length] - CREST[i]) * (at - i);
}

/**
 * The boat at `x` on the painting, when the waves are `phase` (0 to 1) through their round:
 * what they add to its place on a calm sea. Less of it (`share`, 1 to 0) as they leave.
 */
export function onWaves(x: number, phase: number, share = 1): Keyframe {
  const at = x + phase * WAVE_WIDTH;
  // As long as the boat: it doesn't dive into every dent.
  const [before, here, after] = [crestAt(at - 75), crestAt(at), crestAt(at + 75)];
  const down = (before + 2 * here + after) / 4 + DEPTH;
  const tilt = Math.atan2(after - before, 150) * 0.8;
  return {
    transform: `translateY(${((down * share) / BOAT_HEIGHT) * 100}%) rotate(${tilt * share}rad)`,
  };
}

/** A whole round of the waves under a boat that stays where it is. */
export const roundOf = (x: number): Keyframe[] =>
  Array.from({ length: 121 }, (_, i) => onWaves(x, i / 120));
