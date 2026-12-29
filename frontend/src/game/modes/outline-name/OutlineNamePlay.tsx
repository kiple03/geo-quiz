import { countryName, requireDataset } from '../../../data/load';
import MultipleChoice from '../../choice/MultipleChoice';
import OutlineSheet, { OutlinePair } from '../../outline/OutlineSheet';
import '../../outline/outlineRound.css';
import TypedAnswer from '../../typing/TypedAnswer';
import type { PlayProps } from '../types';

const LABEL = 'Country with this outline';

/**
 * One outline question: a shape is shown, the player picks its country from four names or types
 * it. After a wrong answer the answered country's shape is beside it (ADR 0081); the map comes with
 * the results.
 */
function OutlineNamePlay({ data, config, question, feedback, onAnswer, onTypedAnswer }: PlayProps) {
  const name = countryName(data, question.targetId);
  const options = (question.options ?? []).map((id) => ({ id, label: countryName(data, id) }));
  const outlines = requireDataset(data, 'outlines');
  const outline = outlines.get(question.targetId);
  // None for a typed text that named no country, or one without a good shape (`NO_OUTLINE`).
  const wrong = feedback && !feedback.correct ? outlines.get(feedback.answer) : undefined;
  return (
    <div className="round-question outline-question outline-name">
      <p className="game-prompt">Which country has this outline?</p>
      {outline && wrong && feedback ? (
        <OutlinePair
          right={{ outline, name }}
          wrong={{ outline: wrong, name: countryName(data, feedback.answer) }}
        />
      ) : (
        <OutlineSheet
          outline={outline}
          // Neutral while asking: the name would be the answer.
          label={feedback ? `Outline of ${name}` : 'The outline to name'}
        />
      )}
      {config.answerMethod === 'type' ? (
        <TypedAnswer
          label={LABEL}
          feedback={feedback}
          rightAnswer={name}
          onAnswer={onTypedAnswer}
        />
      ) : (
        <MultipleChoice
          label={LABEL}
          options={options}
          correctId={question.targetId}
          chosenId={feedback?.answer}
          onChoose={onAnswer}
        />
      )}
      {/* Always rendered, so screen readers announce the feedback when it appears. */}
      <p className="game-feedback" role="status" data-correct={feedback?.correct}>
        {feedback && (feedback.correct ? `Correct: ${name}.` : `Not quite. The answer is ${name}.`)}
      </p>
    </div>
  );
}

export default OutlineNamePlay;
