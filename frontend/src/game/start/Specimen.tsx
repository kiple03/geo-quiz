import { useMemo } from 'react';
import { useGameData } from '../../data/gameDataContext';
import { seededRng } from '../engine/random';
import { defaultRoundConfig, type AnswerMethod, type RoundConfig } from '../engine/types';
import type { GameMode } from '../modes/types';
import { createRoundQuestions } from '../setup';
import '../game.css';
import './Specimen.css';

interface SpecimenProps {
  mode: GameMode;
  answerMethod: AnswerMethod;
  /** The round's regions; empty for the whole world. */
  regions: readonly string[];
}

const ignore = () => {};

/**
 * Countries the example question never shows, as the asked country or an option (a
 * choice for the start screens' look; rounds still ask about them).
 */
const LEFT_OUT_OF_EXAMPLES: ReadonlySet<string> = new Set(['ISR']);

/** The same seed for the same regions, so switching the question or method keeps the country. */
function seedFor(regions: readonly string[]): number {
  let hash = 7;
  for (const char of regions.join(',')) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

/**
 * A sample question on the flag games' start screen (ADR 0018, Screens: "specimen"):
 * the mode's own question view, so it always looks like the game, with a question the
 * mode builds for the chosen settings (a fixed one per region, from the dataset, so it
 * never depends on which countries are in it). It can't be answered: `inert`, and hidden
 * from screen readers, since the description beside it says the same in words.
 */
function Specimen({ mode, answerMethod, regions }: SpecimenProps) {
  const data = useGameData(mode.datasets);
  const ready = data.status === 'ready' ? data.data : null;
  const regionsKey = regions.join('\n');
  const config: RoundConfig = useMemo(
    () => ({
      ...defaultRoundConfig(mode.id, answerMethod),
      regions: regionsKey ? regionsKey.split('\n') : [],
      questionCount: 1,
    }),
    [mode.id, answerMethod, regionsKey],
  );
  const question = useMemo(() => {
    if (!ready) return undefined;
    const example = mode.example?.(ready, config.regions);
    const countries = (example?.from ?? ready.countries).filter(
      (c) => !LEFT_OUT_OF_EXAMPLES.has(c.id),
    );
    const asking = example
      ? { ...mode, questionPool: () => countries.filter(({ id }) => id === example.asked) }
      : mode;
    const rng = seededRng(seedFor(config.regions));
    return createRoundQuestions(asking, { ...ready, countries }, config, rng)[0];
  }, [mode, ready, config]);
  const { Play } = mode;

  return (
    <figure className="specimen" aria-hidden="true" inert>
      <figcaption className="specimen-caption note">A question will look like this</figcaption>
      <div className="specimen-view">
        {ready && question && (
          <Play
            data={ready}
            config={config}
            question={question}
            history={[]}
            feedback={undefined}
            onAnswer={ignore}
            onTypedAnswer={ignore}
          />
        )}
      </div>
    </figure>
  );
}

export default Specimen;
