import type { Ride } from '../../data/voyage';
import camelsUrl from './storm/camels.webp';
import horsesUrl from './storm/horses.webp';
import sledgeUrl from './storm/sledge.webp';

/** The rides over land, each a sheet of pictures one under the other: six steps, then any at rest. */
interface Sheet {
  url: string;
  width: number;
  height: number;
  frames: number;
  /** The picture of the ride standing still. */
  still: number;
  /** Its middle, from the left, and its top on the painting. */
  middle: number;
  top: number;
}

export const SHEETS: Record<Exclude<Ride, 'boat'>, Sheet> = {
  camels: { url: camelsUrl, width: 460, height: 151, frames: 7, still: 6, middle: 230, top: 592 },
  horses: { url: horsesUrl, width: 485, height: 128, frames: 6, still: 0, middle: 242, top: 618 },
  sledge: { url: sledgeUrl, width: 346, height: 92, frames: 6, still: 0, middle: 178, top: 628 },
};
const STEPS = 6;
const STEP_MS = 115;

/** Lets a ride over land walk for a while; null for the boat. */
export function walk(element: HTMLElement, duration: number): Animation | null {
  const frames = Number(element.dataset.frames);
  if (!frames) return null;
  return element.animate(
    [{ backgroundPositionY: '0%' }, { backgroundPositionY: `${(STEPS / (frames - 1)) * 100}%` }],
    {
      duration: STEPS * STEP_MS,
      iterations: duration / (STEPS * STEP_MS),
      easing: `steps(${STEPS})`,
    },
  );
}
