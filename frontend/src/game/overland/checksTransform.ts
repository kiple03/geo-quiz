/** A country this narrow on screen (px) or narrower gets smaller squares, or they wouldn't show. */
const FULL_SIZE_PX = 32;
const LEAST = 0.42;

/** The pattern's transform for a goal that is `narrow` px at its narrowest, at `scale` px a unit. */
export function checksTransform(narrow: number, scale: number): string {
  const size = Math.min(1, Math.max(LEAST, narrow / FULL_SIZE_PX));
  return `rotate(-8) scale(${size / scale})`;
}
