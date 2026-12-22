import { MAP_WIDTH, toMapPoint } from '../geometry';
import type { SheetArea } from './sheet';

/**
 * The names lettered on the sea (ADR 0048), placed by hand for the Miller map. None contains a
 * country's name; "Indian Ocean" only hints at India, which was accepted.
 */
export interface SeaName {
  /** One line, or two separated by a line break. */
  text: string;
  /** `[longitude, latitude]` of the middle of the first line. */
  at: [number, number];
  /** Letter size in px, before it grows with the zoom. */
  size: number;
  /** Degrees clockwise. */
  turn?: number;
  /** Shown from this many screen px per map unit on, and below `to`. */
  from?: number;
  to?: number;
}

export const SEA_NAMES: readonly SeaName[] = [
  { text: 'Pacific\nOcean', at: [-125, 12], size: 21, from: 0.5 },
  { text: 'Atlantic Ocean', at: [-42, 35], size: 15, turn: -18, from: 0.5 },
  { text: 'Indian\nOcean', at: [84, -18], size: 16, from: 0.5 },
  { text: 'South Atlantic', at: [-17, -30], size: 12, from: 0.5 },
  { text: 'South Pacific', at: [-122, -36], size: 14, from: 0.5 },
  { text: 'Arctic Ocean', at: [-148, 77], size: 11, from: 0.5 },
  { text: 'Southern Ocean', at: [60, -60], size: 13 },
  { text: 'Pacific Ocean', at: [166, 24], size: 11, from: 1.6 },
  { text: 'Mediterranean\nSea', at: [17.4, 34.3], size: 6.6, from: 2.2 },
  { text: 'North Sea', at: [3.2, 56.3], size: 8, from: 2.5 },
  { text: 'Black Sea', at: [34.6, 43], size: 8, from: 2.5 },
  { text: 'Baltic\nSea', at: [18.1, 55.75], size: 5.5, from: 3 },
  { text: 'Bay of Biscay', at: [-8.7, 45.6], size: 6.6, from: 3 },
  { text: 'Caribbean Sea', at: [-75, 14.8], size: 9, from: 2 },
  { text: 'Red Sea', at: [38.3, 20.3], size: 6.5, turn: 62, from: 2.6 },
  { text: 'Tasman Sea', at: [160, -38], size: 10, from: 1.6 },
  { text: 'Coral Sea', at: [155.5, -16.5], size: 9, from: 1.6 },
  { text: 'Bay of\nBengal', at: [87.6, 15], size: 8, from: 1.8 },
  { text: 'Barents Sea', at: [40, 74], size: 8, from: 1.8 },
  { text: 'Bering Sea', at: [-177, 58.5], size: 7.5, from: 1.8 },
  { text: 'Hudson\nBay', at: [-85.5, 60], size: 7.5, from: 1.8 },
  { text: 'Labrador Sea', at: [-53, 58], size: 7.5, turn: -20, from: 1.8 },
  { text: 'Pacific\nOcean', at: [-122, -6], size: 15, to: 0.5 },
  { text: 'Atlantic\nOcean', at: [-42, 33], size: 14, to: 0.5 },
  { text: 'Indian\nOcean', at: [87, -20], size: 14, to: 0.5 },
];

/** Lines are this far apart, and the letters this wide apart, in letter sizes. */
const LINE_HEIGHT = 1.25;
const LETTER_GAP = '0.14em';

/** The names for a drawn piece of the map, as elements placed on it in its px. */
export function letterSea({ left, top, width, k }: SheetArea, phone: boolean): HTMLElement {
  const layer = document.createElement('div');
  layer.className = 'paper-map__names';
  const letters = Math.min(2, Math.max(0.62, Math.sqrt(k))) * (phone && k > 1 ? 0.8 : 1);
  for (const { text, at, size, turn = 0, from = 0, to = Infinity } of SEA_NAMES) {
    if (k < from || k >= to) continue;
    const px = size * letters;
    const [mapX, mapY] = toMapPoint(at);
    const y = (mapY - top) * k;
    const first = Math.floor(left / MAP_WIDTH);
    for (let world = first; world <= Math.floor((left + width / k) / MAP_WIDTH) + 1; world++) {
      const x = (world * MAP_WIDTH + mapX - left) * k;
      if (x < -300 || x > width + 300) continue;
      const name = document.createElement('span');
      name.textContent = text;
      Object.assign(name.style, {
        left: `${x}px`,
        // The first line's letters stand on `y`.
        top: `${y - px}px`,
        fontSize: `${px}px`,
        lineHeight: String(LINE_HEIGHT),
        letterSpacing: LETTER_GAP,
        transformOrigin: `50% ${px}px`,
        transform: `translateX(-50%) rotate(${turn}deg)`,
      });
      layer.append(name);
    }
  }
  return layer;
}
