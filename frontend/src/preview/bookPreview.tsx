// TEMPORARY design preview: the region book with the turning globe. Delete once chosen.
import {
  StrictMode,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createRoot } from 'react-dom/client';
import { geoInterpolate, geoOrthographic, geoPath } from 'd3-geo';
import type { RoughGenerator } from 'roughjs/bin/generator';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/roboto-serif/wdth.css';
import '@fontsource-variable/roboto-serif/wdth-italic.css';
import '../index.css';
import '../screens/home/RegionBook.css';
import '../game/start/RegionGlobe.css';
import './bookPreview.css';
import { GameDataProvider } from '../data/GameDataProvider';
import { useGameData } from '../data/gameDataContext';
import { requireDataset } from '../data/load';
import { findRegionBySlug, REGIONS, WORLD_TINT } from '../game/regions';
import {
  centreFor,
  drawGlobe,
  globeScene,
  RADIUS,
  SIZE,
  type Centre,
  type GlobeFrame,
  type GlobeScene,
} from '../game/start/globeDrawing';
import { drawSwipe, type SketchStroke } from '../screens/home/bookDrawing';
import { motionEnabled, startMotionSetting } from '../settings/motion';
import { startThemeSetting } from '../settings/theme';
import { useRoughGenerator } from '../ui/useRoughGenerator';

startThemeSetting();
startMotionSetting();

const OPTIONS = [
  { value: '', label: 'Whole world', short: 'World', tint: WORLD_TINT },
  ...REGIONS.map((r) => ({ value: r.slug, label: r.label, short: r.label, tint: r.tint })),
];

const TURN_MS = 900;
const WORLD_SPIN_S = 80;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const NO_LAND: GlobeScene = {
  tinted: { type: 'FeatureCollection', features: [] },
  plain: { type: 'FeatureCollection', features: [] },
  capitals: [],
};
const outline =
  geoPath(
    geoOrthographic()
      .scale(RADIUS)
      .translate([SIZE / 2, SIZE / 2]),
  )({ type: 'Sphere' }) ?? '';

/** The old start-screen globe: turns to the region; the world turns slowly round. */
function TurningGlobe({
  regions,
  pad = 0,
  children,
}: {
  regions: string[];
  pad?: number;
  children?: ReactNode;
}) {
  const data = useGameData(['world']);
  const ready = data.status === 'ready' ? data.data : null;
  const key = regions.join(',');
  const scene = useMemo(
    () =>
      ready
        ? globeScene(
            requireDataset(ready, 'world'),
            ready.countries,
            key ? key.split(',') : [],
            'countries',
          )
        : null,
    [ready, key],
  );
  const target = useMemo(() => centreFor(key ? key.split(',') : []), [key]);
  const facing = useRef<Centre>(target);
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const draw = (centre: Centre) => {
      facing.current = centre;
      const frame = drawGlobe(scene ?? NO_LAND, centre);
      for (const k of Object.keys(frame) as (keyof GlobeFrame)[]) {
        svg.current?.querySelector(`[data-part="${k}"]`)?.setAttribute('d', frame[k]);
      }
    };
    const world = key === '';
    const from = facing.current;
    if (!scene || !motionEnabled()) {
      draw(target);
      return;
    }
    const interpolate = geoInterpolate(from, target);
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / TURN_MS);
      if (t < 1) {
        const [lon, lat] = interpolate(easeInOut(t));
        draw([lon, lat]);
      } else if (world) {
        // Then keep turning slowly, west to east, as the Earth does.
        const turned = ((now - start - TURN_MS) / 1000 / WORLD_SPIN_S) * 360;
        draw([target[0] + turned, target[1]]);
      } else {
        draw(target);
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [scene, target, key]);

  return (
    <svg
      ref={svg}
      className="region-globe pv-globe"
      viewBox={`${-pad} ${-pad} ${SIZE + 2 * pad} ${SIZE + 2 * pad}`}
      aria-hidden="true"
      focusable="false"
    >
      <path className="pv-globe-sea" d={outline} />
      <path className="region-globe-graticule" data-part="graticule" />
      <path className="region-globe-plain" data-part="plain" />
      <path className="region-globe-tinted" data-part="tinted" />
      <path className="region-globe-ring" data-part="capitalRings" />
      <path className="region-globe-dot" data-part="capitalDots" />
      <path className="pv-globe-rim" d={outline} />
      {children}
    </svg>
  );
}

function Strokes({ strokes }: { strokes: readonly SketchStroke[] }) {
  return strokes.map(({ d, kind }, i) => <path key={i} className={`book-${kind}`} d={d} />);
}

function useCounts() {
  const data = useGameData([]);
  const countries = data.status === 'ready' ? data.data.countries : [];
  return (slug: string) => {
    const region = findRegionBySlug(slug);
    return countries.filter((c) => !region || c.region === region.name).length || null;
  };
}

interface VariantProps {
  value: string;
  onChoose: (v: string) => void;
  generator: RoughGenerator | null;
}

const tintVar = (tint: string) =>
  ({
    '--book-tint': `var(--tint-${tint})`,
    '--start-tint': `var(--tint-${tint})`,
  }) as CSSProperties;

function Book({ variant, tint, children }: { variant: string; tint: string; children: ReactNode }) {
  return (
    <div className={`region-book pv-book pv-book--${variant}`} style={tintVar(tint)}>
      <div className="book-cover">
        <span className="book-corner book-corner--tl" />
        <span className="book-corner book-corner--tr" />
        <span className="book-corner book-corner--bl" />
        <span className="book-corner book-corner--br" />
        <div className="book-leaves pv-leaves">{children}</div>
      </div>
    </div>
  );
}

/** A: the left page is the atlas's contents. */
function Contents({ value, onChoose, generator }: VariantProps) {
  const count = useCounts();
  const option = OPTIONS.find((o) => o.value === value)!;
  return (
    <Book variant="contents" tint={option.tint}>
      <div className="book-page book-page--left">
        <fieldset className="pv-contents">
          <legend className="pv-contents-title">Contents</legend>
          {OPTIONS.map((o, i) => (
            <label key={o.value} className="pv-line" style={tintVar(o.tint)}>
              <input
                type="radio"
                name="pv-a"
                checked={value === o.value}
                onChange={() => onChoose(o.value)}
              />
              <span className="pv-line-name">
                {value === o.value && generator && (
                  <svg
                    className="book-swipe pv-swipe"
                    viewBox="0 0 300 60"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <Strokes strokes={drawSwipe(generator, i + 7)} />
                  </svg>
                )}
                <span className="pv-line-text">{o.label}</span>
              </span>
              <span className="pv-leader" aria-hidden="true" />
              <span className="pv-line-count figure">{count(o.value)}</span>
            </label>
          ))}
        </fieldset>
        <p className="pv-foot note">Countries per region</p>
      </div>
      <div className="book-page book-page--right pv-plate">
        <TurningGlobe regions={value ? [findRegionBySlug(value)!.name] : []} />
        <p className="pv-caption note">{option.label}</p>
      </div>
    </Book>
  );
}

function jitter(text: string, seed: number) {
  let s = seed * 97 + 13;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5;
  return [...text].map(() => ({ turn: next() * 3, lift: next() * 3 }));
}

/** B: today's lettered title page, with thumb-index tabs cut into its edge. */
function ThumbIndex({ value, onChoose, generator }: VariantProps) {
  const count = useCounts();
  const index = OPTIONS.findIndex((o) => o.value === value);
  const option = OPTIONS[index];
  const label = option.label.toUpperCase();
  return (
    <Book variant="thumb" tint={option.tint}>
      <fieldset className="pv-thumbs">
        <legend className="visually-hidden">Region</legend>
        {OPTIONS.map((o) => (
          <label key={o.value} className="pv-thumb" style={tintVar(o.tint)}>
            <input
              type="radio"
              name="pv-b"
              checked={value === o.value}
              onChange={() => onChoose(o.value)}
              aria-label={o.label}
            />
            <span>{o.short}</span>
          </label>
        ))}
      </fieldset>
      <div
        className="book-page book-page--left pv-titlepage"
        style={{ '--letters': label.length } as CSSProperties}
      >
        <div className="book-title-block" key={value}>
          {generator && (
            <svg
              className="book-swipe"
              viewBox="0 0 300 60"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <Strokes strokes={drawSwipe(generator, index + 7)} />
            </svg>
          )}
          <p className="book-title">
            {jitter(label, index).map(({ turn, lift }, i) => (
              <span key={i} style={{ transform: `translateY(${lift}px) rotate(${turn}deg)` }}>
                {label[i]}
              </span>
            ))}
          </p>
        </div>
        <p className="book-count note">{count(value)} countries</p>
      </div>
      <div className="book-page book-page--right pv-plate">
        <TurningGlobe regions={value ? [findRegionBySlug(value)!.name] : []} />
      </div>
    </Book>
  );
}

/** C: the left page is a map key; the globe's name is lettered round its rim. */
function MapKey({ value, onChoose, generator }: VariantProps) {
  const count = useCounts();
  const index = OPTIONS.findIndex((o) => o.value === value);
  const option = OPTIONS[index];
  const swatch = (i: number, on: boolean) =>
    generator
      ? generator
          .toPaths(
            generator.rectangle(3, 3, 38, 26, {
              seed: i + 3,
              roughness: 1.4,
              stroke: 'ink',
              fill: 'tint',
              fillStyle: on ? 'solid' : 'hachure',
              hachureGap: 4,
              fillWeight: 1.3,
            }),
          )
          .map((p) => ({
            d: p.d,
            kind: (p.fill === 'tint'
              ? 'fill'
              : p.stroke === 'tint'
                ? 'hatch'
                : 'line') as SketchStroke['kind'],
          }))
      : [];
  const ticks = useMemo(() => {
    const parts: string[] = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const r1 = RADIUS + 14;
      const r2 = RADIUS + (i % 6 === 0 ? 34 : 24);
      const c = SIZE / 2;
      parts.push(
        `M${c + r1 * Math.cos(a)},${c + r1 * Math.sin(a)}L${c + r2 * Math.cos(a)},${c + r2 * Math.sin(a)}`,
      );
    }
    return parts.join('');
  }, []);
  const arcR = RADIUS + 62;
  const arc = `M${SIZE / 2 - arcR},${SIZE / 2} A${arcR},${arcR} 0 0 1 ${SIZE / 2 + arcR},${SIZE / 2}`;
  return (
    <Book variant="key" tint={option.tint}>
      <div className="book-page book-page--left">
        <fieldset className="pv-key">
          <legend className="pv-key-title">Key</legend>
          {OPTIONS.map((o, i) => (
            <label key={o.value} className="pv-key-row" style={tintVar(o.tint)}>
              <input
                type="radio"
                name="pv-c"
                checked={value === o.value}
                onChange={() => onChoose(o.value)}
              />
              <svg className="pv-swatch" viewBox="0 0 44 32" aria-hidden="true">
                <Strokes strokes={swatch(i, value === o.value)} />
              </svg>
              <span className="pv-key-name">{o.label}</span>
              <span className="pv-key-count note">{count(o.value)} countries</span>
            </label>
          ))}
        </fieldset>
      </div>
      <div className="book-page book-page--right pv-plate">
        <TurningGlobe regions={value ? [findRegionBySlug(value)!.name] : []} pad={110}>
          <path className="pv-ticks" d={ticks} />
          <path id="pv-arc" d={arc} fill="none" />
          <text className="pv-arc-text" key={value}>
            <textPath href="#pv-arc" startOffset="50%" textAnchor="middle">
              {option.label.toUpperCase()}
            </textPath>
          </text>
        </TurningGlobe>
      </div>
    </Book>
  );
}

const VARIANTS = [
  { id: 'contents', name: 'A · Contents page', Component: Contents },
  { id: 'thumb', name: 'B · Title page with thumb index', Component: ThumbIndex },
  { id: 'key', name: 'C · Map key', Component: MapKey },
];

function Preview() {
  const [variant, setVariant] = useState(
    () => new URLSearchParams(location.search).get('v') ?? 'contents',
  );
  const [value, setValue] = useState('europe');
  const generator = useRoughGenerator();
  const { Component } = VARIANTS.find((v) => v.id === variant) ?? VARIANTS[0];
  return (
    <main className="pv-main">
      <nav className="pv-switch">
        {VARIANTS.map((v) => (
          <button
            key={v.id}
            type="button"
            aria-pressed={v.id === variant}
            onClick={() => setVariant(v.id)}
          >
            {v.name}
          </button>
        ))}
      </nav>
      <Component value={value} onChoose={setValue} generator={generator} />
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GameDataProvider>
      <Preview />
    </GameDataProvider>
  </StrictMode>,
);
