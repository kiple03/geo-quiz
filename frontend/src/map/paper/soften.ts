/**
 * The soft edges of the paper map's coasts (ADR 0048), worked out on a small picture of the
 * land instead of with the canvas's `filter`, which Safari doesn't have. No DOM here.
 */

/** Each pixel's distance to the nearest one that is set, in pixels (within a few percent). */
export function distances(set: ArrayLike<number>, width: number, height: number): Float32Array {
  const out = new Float32Array(width * height);
  const far = width + height;
  const near = (at: number, from: number, step: number) => {
    if (out[from] + step < out[at]) out[at] = out[from] + step;
  };
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      out[i] = set[i] ? 0 : far;
      if (x > 0) near(i, i - 1, 1);
      if (y === 0) continue;
      near(i, i - width, 1);
      if (x > 0) near(i, i - width - 1, Math.SQRT2);
      if (x < width - 1) near(i, i - width + 1, Math.SQRT2);
    }
  }
  for (let y = height - 1, i = width * height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--, i--) {
      if (x < width - 1) near(i, i + 1, 1);
      if (y === height - 1) continue;
      near(i, i + width, 1);
      if (x < width - 1) near(i, i + width + 1, Math.SQRT2);
      if (x > 0) near(i, i + width - 1, Math.SQRT2);
    }
  }
  return out;
}

/** One pass of a box blur along lines of `length` pixels, `step` apart; edges go on as they are. */
function boxBlur(
  from: Float32Array,
  to: Float32Array,
  { lines, lineStep, length, step }: Record<'lines' | 'lineStep' | 'length' | 'step', number>,
  radius: number,
) {
  // Part of the outermost pixels counts, so any radius is possible.
  const whole = Math.floor(radius);
  const part = radius - whole;
  const share = 1 / (2 * radius + 1);
  for (let line = 0; line < lines; line++) {
    const start = line * lineStep;
    const at = (i: number) => from[start + Math.max(0, Math.min(length - 1, i)) * step];
    let sum = 0;
    for (let i = -whole; i <= whole; i++) sum += at(i);
    for (let i = 0; i < length; i++) {
      to[start + i * step] = (sum + part * (at(i - whole - 1) + at(i + whole + 1))) * share;
      sum += at(i + whole + 1) - at(i - whole);
    }
  }
}

/** A Gaussian blur, nearly: three box blurs each way. `sigma` in pixels. */
export function blurred(
  values: Float32Array,
  width: number,
  height: number,
  sigma: number,
): Float32Array {
  const radius = (Math.sqrt(4 * sigma * sigma + 1) - 1) / 2;
  let [now, next] = [Float32Array.from(values), new Float32Array(values.length)];
  const across = { lines: height, lineStep: width, length: width, step: 1 };
  const down = { lines: width, lineStep: 1, length: height, step: width };
  for (const way of [across, down, across, down, across, down]) {
    boxBlur(now, next, way, radius);
    [now, next] = [next, now];
  }
  return now;
}

/** How strong the sea's glow is (0 to 1) this far from the coast, in glow widths. */
const SEA_GLOW: readonly [number, number][] = [
  [0, 0.76],
  [0.2, 0.71],
  [0.4, 0.58],
  [0.75, 0.4],
  [1.15, 0.15],
  [1.4, 0],
];

export function seaGlow(distance: number): number {
  for (let i = 1; i < SEA_GLOW.length; i++) {
    const [d1, a1] = SEA_GLOW[i];
    if (distance >= d1) continue;
    const [d0, a0] = SEA_GLOW[i - 1];
    return a0 + ((a1 - a0) * (Math.max(d0, distance) - d0)) / (d1 - d0);
  }
  return 0;
}

/** Clouds of noise from 0 to 1 on a square that joins on all four sides. */
export function clouds(size: number): Float32Array {
  const out = new Float32Array(size * size);
  for (let octave = 0, share = 0.5, cells = 9; octave < 5; octave++, share /= 2, cells *= 2) {
    const lattice = Float32Array.from({ length: cells * cells }, (_, i) => {
      const [x, y] = [i % cells, Math.floor(i / cells)];
      const s = Math.sin(x * 127.1 + y * 311.7 + octave * 74.7 + 3) * 43758.5453;
      return s - Math.floor(s);
    });
    for (let y = 0; y < size; y++) {
      const [row, below, v] = between(y, size, cells);
      for (let x = 0; x < size; x++) {
        const [left, right, u] = between(x, size, cells);
        const top = lattice[row * cells + left] * (1 - u) + lattice[row * cells + right] * u;
        const under = lattice[below * cells + left] * (1 - u) + lattice[below * cells + right] * u;
        out[y * size + x] += share * (top * (1 - v) + under * v);
      }
    }
  }
  return out;
}

/** The two lattice points a pixel is between, the last one before the first, and how far. */
function between(at: number, size: number, cells: number): [number, number, number] {
  const f = (at / size) * cells;
  const i = Math.floor(f);
  const t = f - i;
  return [i, (i + 1) % cells, t * t * (3 - 2 * t)];
}
