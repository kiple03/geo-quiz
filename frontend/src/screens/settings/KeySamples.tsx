import { useEffect, useState } from 'react';
import type { MotionChoice } from '../../settings/motion';
import type { SpeedrunChoice } from '../../settings/speedrun';
import type { ThemeChoice } from '../../settings/theme';
import ScaleBar, { type ScaleSegment } from '../../ui/ScaleBar';

/*
 * The settings page's motif (ADR 0026): it is the atlas's key, and each entry has a small
 * sample beside it, as a legend shows a symbol beside its meaning. Decoration only
 * (`aria-hidden`): the entry's words say the same.
 */

const LAND = 'M-5 52C8 40 14 46 24 34S36 14 52 18S74 6 84 16S102 30 101 40L101 75L-5 75Z';

/**
 * A little map in one theme's colours. `color-scheme` on its box makes the tokens'
 * `light-dark()` resolve to that theme, whatever the page's own.
 */
function Swatch({ scheme, className }: { scheme: 'light' | 'dark'; className?: string }) {
  return (
    <div className={`key-swatch ${className ?? ''}`} style={{ colorScheme: scheme }}>
      <svg viewBox="0 0 96 70" preserveAspectRatio="xMidYMid slice" focusable="false">
        <rect width="96" height="70" className="key-paper" />
        <path d="M0 60Q20 54 36 62T80 70L0 70Z" className="key-water" />
        <path d={LAND} className="key-land" />
        <path d="M40 34Q52 28 60 40T78 44" className="key-border" />
        <circle cx="58" cy="28" r="2.4" className="key-town" />
      </svg>
    </div>
  );
}

/** Theme: the map by day, by night, or both, split as the device decides. */
export function ThemeSample({ choice }: { choice: ThemeChoice }) {
  return (
    <div className="key-sample" aria-hidden="true">
      {choice === 'device' ? (
        <>
          <Swatch scheme="dark" />
          <Swatch scheme="light" className="key-swatch--half" />
          <svg className="key-split" viewBox="0 0 96 70" preserveAspectRatio="none">
            <path d="M62 0 34 70" />
          </svg>
        </>
      ) : (
        <Swatch scheme={choice === 'night' ? 'dark' : 'light'} />
      )}
    </div>
  );
}

/**
 * Animations: a pin drops and the country's border inks in, again every few seconds.
 * With animations off (the page's own setting), it shows the end at once.
 */
export function MotionSample({ choice }: { choice: MotionChoice }) {
  return (
    <div className="key-sample" aria-hidden="true">
      {/* A new key restarts the loop when the choice changes. */}
      <svg key={choice} className="key-motion" viewBox="0 0 96 70" focusable="false">
        <rect width="96" height="70" className="key-water" />
        <path
          d="M-4 46C10 38 20 44 30 30S50 20 62 26S90 18 100 30L100 74L-4 74Z"
          className="key-neighbour"
        />
        <path
          d="M36 40C40 32 52 30 58 36S66 52 56 56S38 50 36 40Z"
          pathLength={1}
          className="key-found"
        />
        <g className="key-pin">
          <path d="M48 44C48 44 41 34 41 29.5A7 7 0 0 1 55 29.5C55 34 48 44 48 44Z" />
          <circle cx="48" cy="29.5" r="2.4" />
        </g>
      </svg>
    </div>
  );
}

type Phase = 'asking' | 'shown' | 'next';

/** How long each step of the speedrun sample lasts, in ms. */
const ASKING_MS = 900;
const SHOWN_MS = { on: 1000, off: 1500 } as const;
const NEXT_PRESSED_MS = 350;

/**
 * Speedrun: the round's scale bar. Each question is answered right; then the round
 * waits for "Next" (off) or moves on by itself after a second (on). With animations off,
 * one still moment of it.
 */
export function SpeedrunSample({ choice, moving }: { choice: SpeedrunChoice; moving: boolean }) {
  const [step, setStep] = useState<{ answered: number; phase: Phase }>({
    answered: 4,
    phase: 'shown',
  });

  useEffect(() => {
    if (!moving) return;
    let answered = 0;
    let phase: Phase = 'asking';
    let timer: ReturnType<typeof setTimeout>;
    const show = () => setStep({ answered, phase });
    const advance = () => {
      if (phase === 'asking') {
        answered += 1;
        phase = 'shown';
        timer = setTimeout(advance, SHOWN_MS[choice]);
      } else if (phase === 'shown' && choice === 'off') {
        phase = 'next';
        timer = setTimeout(advance, NEXT_PRESSED_MS);
      } else {
        // After the tenth, start the round again.
        if (answered === 10) answered = 0;
        phase = 'asking';
        timer = setTimeout(advance, ASKING_MS);
      }
      show();
    };
    show();
    timer = setTimeout(advance, ASKING_MS);
    return () => clearTimeout(timer);
  }, [choice, moving]);

  const { answered, phase } = moving ? step : { answered: 4, phase: 'shown' as Phase };
  const segments: ScaleSegment[] = Array.from({ length: 10 }, (_, i) =>
    i < answered ? 'right' : i === answered && phase === 'asking' ? 'current' : 'upcoming',
  );
  const waiting = choice === 'off' && phase !== 'asking';
  return (
    <div className="key-sample key-speedrun" aria-hidden="true">
      <ScaleBar segments={segments} className="key-scale" />
      <div className="key-speedrun-line">
        <span>Q {phase === 'asking' ? answered + 1 : answered}</span>
        <span
          className={`key-next${waiting ? '' : ' key-next--gone'}${phase === 'next' ? ' key-next--pressed' : ''}`}
        >
          Next
        </span>
      </div>
    </div>
  );
}
