import type { VoyageDanger } from '../../../data/voyage';
import cloudBack from './cloud-back.webp';
import cloudFront from './cloud-front.webp';
import cloudHaze from './cloud-haze.webp';
import rainDark from './rain-dark.svg';
import rainDrift from './rain-drift.webp';
import rainLight from './rain-light.svg';
import sandBack from './sand-back.webp';
import sandDark from './sand-dark.svg';
import sandDrift from './sand-drift.webp';
import sandFront from './sand-front.webp';
import sandHaze from './sand-haze.webp';
import sandLight from './sand-light.svg';
import sandWall from './sand-wall.webp';
import snowBack from './snow-back.webp';
import snowDrift from './snow-drift.webp';
import snowFar from './snow-far.svg';
import snowFront from './snow-front.webp';
import snowHaze from './snow-haze.webp';
import snowNear from './snow-near.svg';
import snowWall from './snow-wall.webp';
import waveBack from './wave-back.webp';
import waveFront from './wave-front.webp';

export type DangerKind = VoyageDanger['kind'];

interface Pictures {
  /** Two banks of clouds: behind, and in front. */
  back: string;
  front: string;
  /** What hides the unknown. */
  haze: string;
  wall: string | null;
  /** What blows along the ground. */
  drift: string | null;
  /** What falls: over the painting, and over the paper of the page. */
  light: readonly string[];
  dark: readonly string[];
}

const clouds = { back: cloudBack, front: cloudFront, haze: cloudHaze, wall: null };
const rain = { light: [rainLight], dark: [rainDark] };

/** Only the pictures of the danger that is shown are loaded. */
export const PICTURES: Record<DangerKind, Pictures> = {
  sea: { ...clouds, ...rain, drift: null },
  rain: { ...clouds, ...rain, drift: rainDrift },
  sand: {
    back: sandBack,
    front: sandFront,
    haze: sandHaze,
    wall: sandWall,
    drift: sandDrift,
    light: [sandLight],
    dark: [sandDark],
  },
  snow: {
    back: snowBack,
    front: snowFront,
    haze: snowHaze,
    wall: snowWall,
    drift: snowDrift,
    light: [snowFar, snowNear],
    dark: [snowFar, snowNear],
  },
};

/** Everything of it on the painting and behind the title. */
export const dangerPictures = ({ kind, dark }: VoyageDanger): string[] => {
  const { back, front, haze, wall, drift, light } = PICTURES[kind];
  const waves = kind === 'sea' ? [waveBack, waveFront] : [];
  return [dark.url, back, front, haze, ...light, ...waves, wall ?? [], drift ?? []].flat();
};

/** Thunder comes with rain only. */
export const thunders = (kind: DangerKind) => kind === 'sea' || kind === 'rain';

const NAMES: Record<DangerKind, string> = {
  sea: 'a storm',
  sand: 'a sandstorm',
  snow: 'a snowstorm',
  rain: 'a rainstorm',
};

export const unknownBehind = (kind: DangerKind) =>
  `Today’s country, still unknown behind ${NAMES[kind]}`;
