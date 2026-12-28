import { countryName, requireDataset } from '../../../data/load';
import MultipleChoice from '../../choice/MultipleChoice';
import OutlineSheet from '../../outline/OutlineSheet';
import '../../outline/outlineRound.css';
import TypedAnswer from '../../typing/TypedAnswer';
import type { PlayProps } from '../types';

const LABEL = 'Country with this outline';

/**
 * One outline question: a shape is shown, the player picks its country from four names or types
 * it. The shape stays as it is after the answer; the map comes with the results.
 */
function OutlineNamePlay({ data, config, question, feedback, onAnswer, onTypedAnswer }: PlayProps) {
  const name = countryName(data, question.targetId);
  const options = (question.options ?? []).map((id) => ({ id, label: countryName(data, id) }));
  return (
    <div className="round-question outline-question outline-name">
      <p className="game-prompt">Which country has this outline?</p>
      <OutlineSheet
        outline={requireDataset(data, 'outlines').get(question.targetId)}
        // Neutral while asking: the name would be the answer.
        label={feedback ? `Outline of ${name}` : 'The outline to name'}
      />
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
