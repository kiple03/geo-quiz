import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { Stretch, Voyage, VoyageDanger } from '../../../data/voyage';
import { useMotion } from '../../../settings/motion';
import Crew from '../rides/Crew';
import boltUrl from './bolt.svg';
import { PICTURES, thunders, type DangerKind } from './dangers';
import leafUrl from './leaf.svg';
import splashUrl from './splash.svg';
import './Storm.css';
import { WAVE_MS, roundOf } from './swell';
import waveBackUrl from './wave-back.webp';
import waveFrontUrl from './wave-front.webp';

const px = (properties: Record<string, number>) => properties as CSSProperties;
const picture = (url: string) => ({ backgroundImage: `url("${url}")` });

/**
 * The danger on the painting, on the strip the painting is on: everything is placed in the
 * painting's own px. Whole pictures moved by CSS, so a phone keeps it smooth. As it passes
 * (`passing.ts`), its left side moves over the view with what is in it held still.
 */
function Storm({
  voyage,
  danger,
  way,
  resting,
}: {
  voyage: Voyage;
  danger: VoyageDanger;
  /** Today's, or the crew at rest (`restingAt`). */
  way: readonly Stretch[];
  /** The crew isn't on its way yet (`useSailing` moves the boat then). */
  resting: boolean;
}) {
  const { kind, from, dark, water } = danger;
  const { back, front, haze, wall, drift } = PICTURES[kind];
  const { mist: edge, rest } = voyage;
  const ref = useSwell(resting ? rest.at - (water ?? from) : null);
  return (
    <span
      ref={ref}
      className={`storm storm--${kind}${resting ? '' : ' storm--leaving'}`}
      data-part="storm"
      style={px({ '--storm': from })}
      aria-hidden="true"
    >
      <span className="storm-side">
        <span className="storm-content">
          <img
            className="journey-piece"
            src={dark.url}
            alt=""
            draggable={false}
            style={px({ '--from': dark.from, '--width': dark.width })}
          />
          <img
            className="storm-haze"
            src={haze}
            alt=""
            draggable={false}
            style={px({ '--from': edge - 560 })}
          />
          {wall && (
            <img
              className="storm-wall"
              src={wall}
              alt=""
              draggable={false}
              style={px({ '--from': edge - 520 })}
            />
          )}
          <span className="storm-band storm-clouds-back" style={picture(back)} />
          {thunders(kind) && (
            <>
              <img
                className="storm-bolt"
                src={boltUrl}
                alt=""
                style={px({ '--from': edge - 210 })}
              />
              <img
                className="storm-bolt"
                src={boltUrl}
                alt=""
                style={px({ '--from': edge + 170 })}
              />
            </>
          )}
          <span className="storm-band storm-clouds-front" style={picture(front)} />
          {kind === 'sea' && (
            <span className="storm-sea" style={px({ '--water': water ?? from })}>
              <span className="storm-band storm-waves-back" style={picture(waveBackUrl)} />
              <span className="storm-swell">
                <Crew way={way} />
              </span>
              <span
                className="storm-band storm-waves-front"
                data-part="waves"
                style={picture(waveFrontUrl)}
              />
            </span>
          )}
          {drift && (
            <>
              <span className="storm-band storm-drift-back" style={picture(drift)} />
              <Crew way={way} />
              <span className="storm-band storm-drift-front" style={picture(drift)} />
            </>
          )}
          {kind === 'rain' && (
            <>
              <span className="storm-band storm-splash" style={picture(splashUrl)} />
              <span className="storm-band storm-splash" style={picture(splashUrl)} />
              {[0, 1, 2, 3].map((n) => (
                <img
                  key={n}
                  className="storm-leaf"
                  src={leafUrl}
                  alt=""
                  style={px({ '--from': edge - 700 + n * 260, '--n': n })}
                />
              ))}
            </>
          )}
        </span>
      </span>
    </span>
  );
}

/**
 * The waves go by, and a boat at rest goes up and down with them, in step with their picture,
 * which begins `at` before it. Null: something else moves the boat.
 */
function useSwell(at: number | null) {
  const ref = useRef<HTMLSpanElement>(null);
  const motion = useMotion();
  useLayoutEffect(() => {
    const waves = ref.current?.querySelector('[data-part="waves"]');
    const swell = ref.current?.querySelector('.storm-swell .journey-boat');
    if (!motion || !waves?.animate) return;
    const timing = { duration: WAVE_MS, iterations: Infinity };
    const animations = [
      waves.animate(
        [{ transform: 'translateX(0)' }, { transform: `translateX(${-WAVES_SHARE}%)` }],
        timing,
      ),
    ];
    if (swell && at !== null) {
      animations.push(swell.animate(roundOf(at), { ...timing, composite: 'add' }));
    }
    // On the page's own clock, whenever each is first drawn (`wavesNow`).
    for (const animation of animations) animation.startTime = 0;
    return () => animations.forEach((animation) => animation.cancel());
  }, [at, motion]);
  return ref;
}

/** The front waves are four rounds of their picture wide. */
const WAVES_SHARE = 25;

/** What falls, in front of a box that stays where it is on the screen. */
export function Falling({ kind, on }: { kind: DangerKind; on: 'painting' | 'paper' }) {
  return (
    <Clearing soft={on === 'paper'}>
      {PICTURES[kind][on === 'painting' ? 'light' : 'dark'].map((url) => (
        <span
          key={url}
          className={`storm-fall storm-fall--${kind} storm-fall--${on}`}
          style={picture(url)}
        />
      ))}
      {thunders(kind) && <span className="storm-flash" />}
    </Clearing>
  );
}

/** Over the page's paper: less light, and what falls. */
export function StormOnPage({ kind }: { kind: DangerKind }) {
  return (
    <div className="storm-page" aria-hidden="true">
      <Clearing soft>
        <span className={`storm-dim storm-dim--${kind}`} />
      </Clearing>
      <Falling kind={kind} on="paper" />
    </div>
  );
}

/** Clouds behind the page's title. */
export function StormySky({ kind }: { kind: DangerKind }) {
  const { back, front } = PICTURES[kind];
  return (
    <div className="storm-page" aria-hidden="true">
      <Clearing>
        <span className={`storm-sky storm-sky--${kind}`}>
          <span className="storm-sky-back" style={picture(back)} />
          <span className="storm-sky-front" style={picture(front)} />
        </span>
      </Clearing>
      <StormBack kind={kind} />
    </div>
  );
}

/**
 * The danger's back, which rolls over the box and takes the danger with it: sunlight, the great
 * cloud, and over the painting (`heap`) a lower one nearer by. Just outside the box until then.
 */
export function StormBack({ kind, heap = false }: { kind: DangerKind; heap?: boolean }) {
  const cloud = (part: 'tower' | 'heap') => (
    <img
      className={`storm-back storm-back--${part}`}
      data-part={part}
      src={PICTURES[kind][part]}
      alt=""
      draggable={false}
    />
  );
  return (
    <>
      <span className="storm-sunlight" data-part="sunlight" />
      {cloud('tower')}
      {heap && cloud('heap')}
    </>
  );
}

/**
 * Its left side moves over the box as the danger passes, in step on the whole page: `soft` as the
 * edge of a shadow, or cut off straight, under the great cloud.
 */
const Clearing = ({ soft = false, children }: { soft?: boolean; children: ReactNode }) => (
  <span className={`storm-clearing${soft ? ' storm-clearing--soft' : ''}`} data-part="clearing">
    <span>{children}</span>
  </span>
);

export default Storm;
