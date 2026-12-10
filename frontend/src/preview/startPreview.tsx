// TEMPORARY design preview: the countries setting on a start screen. Delete once chosen.
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/roboto-serif/wdth.css';
import '@fontsource-variable/roboto-serif/wdth-italic.css';
import '../index.css';
import './startPreview.css';
import { GameDataProvider } from '../data/GameDataProvider';
import { useGameData } from '../data/gameDataContext';
import { REGIONS } from '../game/regions';
import RegionGlobe from '../game/start/RegionGlobe';
import '../game/start/StartScreen.css';
import ChipPicker from '../ui/ChipPicker';
import { startMotionSetting } from '../settings/motion';
import { startThemeSetting } from '../settings/theme';

startThemeSetting();
startMotionSetting();

type Pool = 'un' | 'all';

/** Lists names as "A, B and 4 more". */
function some(names: string[], shown = 3) {
  if (names.length <= shown + 1) return names.join(', ').replace(/, ([^,]*)$/, ' and $1');
  return `${names.slice(0, shown).join(', ')} and ${names.length - shown} more`;
}

function useRegionCounts(region: string) {
  const data = useGameData([]);
  const countries = data.status === 'ready' ? data.data.countries : [];
  const inRegion = countries.filter((c) => !region || c.region === region);
  // Independent states, and three the source doesn't mark independent.
  const counted = (c: { id: string; independent: boolean }) =>
    c.independent || ['PSE', 'TWN', 'UNK'].includes(c.id);
  return {
    un: inRegion.filter(counted).length,
    all: inRegion.length,
    left: inRegion.filter((c) => !counted(c)).map((c) => c.name),
  };
}

interface Props {
  pool: Pool;
  setPool: (p: Pool) => void;
  region: string;
}

/** 1: a third row of chips, like "Answer by". */
function ChipRow({ pool, setPool, region }: Props) {
  const { un, all, left } = useRegionCounts(region);
  return (
    <ChipPicker
      legend="Countries"
      name="countries"
      options={[
        { value: 'un', label: `${un} countries` },
        { value: 'all', label: `All ${all}, with territories` },
      ]}
      checked={pool}
      onChoose={(v) => setPool(v as Pool)}
      hint={
        pool === 'un'
          ? `Territories not asked: ${some(left)}.`
          : `Territories asked too: ${some(left)}.`
      }
    />
  );
}

/** 2: part of the region line, with a checkbox under it. */
function RegionLine({ pool, setPool, region }: Props) {
  const { un, all, left } = useRegionCounts(region);
  return (
    <div className="start-only">
      <p className="chip-picker-legend">Region</p>
      <p className="note">
        {region || 'Whole world'}, {pool === 'un' ? `${un} UN members` : `all ${all} places`} ·{' '}
        <a href="#">Change</a>
      </p>
      <label className="pv-check">
        <input
          type="checkbox"
          checked={pool === 'all'}
          onChange={(e) => setPool(e.target.checked ? 'all' : 'un')}
        />
        <span>
          Ask about the {left.length} territories too
          <span className="pv-check-sub note">{some(left)}</span>
        </span>
      </label>
    </div>
  );
}

/** 3: an atlas footnote under the choices, its marker on the region line. */
function Footnote({ pool, setPool, region }: Props) {
  const { un, all, left } = useRegionCounts(region);
  return (
    <>
      <div className="start-only">
        <p className="chip-picker-legend">Region</p>
        <p className="note">
          {region || 'Whole world'}
          <sup className="pv-mark">*</sup> · <a href="#">Change</a>
        </p>
      </div>
      <p className="pv-footnote note">
        <span className="pv-mark">*</span>{' '}
        {pool === 'un' ? (
          <>
            The {un} UN member states. Left out: {some(left, 6)}.{' '}
            <button type="button" className="pv-link" onClick={() => setPool('all')}>
              Ask them too
            </button>
          </>
        ) : (
          <>
            All {all} places, territories too.{' '}
            <button type="button" className="pv-link" onClick={() => setPool('un')}>
              UN members only
            </button>
          </>
        )}
      </p>
    </>
  );
}

const VARIANTS = [
  { id: 'chips', name: '1 · A row of chips', Setting: ChipRow },
  { id: 'line', name: '2 · On the region line', Setting: RegionLine },
  { id: 'foot', name: '3 · An atlas footnote', Setting: Footnote },
];

function Preview() {
  const [variant, setVariant] = useState(
    () => new URLSearchParams(location.search).get('v') ?? 'chips',
  );
  const [pool, setPool] = useState<Pool>('un');
  const [region, setRegion] = useState('Europe');
  const { Setting } = VARIANTS.find((v) => v.id === variant) ?? VARIANTS[0];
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
        <select
          value={region}
          onChange={(e) => setRegion(e.target.value)}
          aria-label="Region (preview only)"
        >
          <option value="">Whole world</option>
          {REGIONS.map((r) => (
            <option key={r.name}>{r.name}</option>
          ))}
        </select>
      </nav>
      <section className="start-screen start-screen--globe tint-sage">
        <div className="start-sheet">
          <RegionGlobe regions={region ? [region] : []} marks="capitals" />
          <div className="start-body">
            <div className="start-head">
              <a className="start-back" href="#">
                Back to the atlas
              </a>
              <h1 className="start-title">
                <span className="start-tint" aria-hidden="true" />
                Capitals
              </h1>
              <p className="start-description note">
                A country is named. Pick its capital from four.
              </p>
            </div>
            <div className="start-choices">
              <ChipPicker
                legend="Question"
                name="question"
                options={[
                  { value: 'a', label: 'Name the capital' },
                  { value: 'b', label: 'Whose capital?' },
                ]}
                checked="a"
                onChoose={() => {}}
              />
              <ChipPicker
                legend="Answer by"
                name="answer"
                options={[
                  { value: 'pick', label: 'Picking from four' },
                  { value: 'type', label: 'Typing' },
                ]}
                checked="pick"
                onChoose={() => {}}
              />
              <Setting pool={pool} setPool={setPool} region={region} />
            </div>
            <div className="start-foot">
              <p className="start-best note">
                Your best here: <span className="figure">10 of 10 in 0:13.7</span>
              </p>
              <a className="button button--map" href="#">
                Start the round
              </a>
            </div>
          </div>
        </div>
      </section>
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
