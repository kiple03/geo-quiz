import { countryName, requireDataset } from '../../../data/load';
import MultipleChoice from '../../choice/MultipleChoice';
import { nameStyle } from '../../nameStyle';
import OutlineSheet from '../../outline/OutlineSheet';
import '../../outline/outlineRound.css';
import type { PlayProps } from '../types';

/** One outline question: a country is named, the player picks its shape from four. */
function OutlinePickPlay({ data, question, feedback, onAnswer }: PlayProps) {
  const name = countryName(data, question.targetId);
  const outlines = requireDataset(data, 'outlines');
  // While asking, an option is "Outline 2" to screen readers, never its country.
  const options = (question.options ?? []).map((id, i) => ({
    id,
    label: countryName(data, id),
    askingLabel: `Outline ${i + 1}`,
    content: <OutlineSheet outline={outlines.get(id)} />,
  }));
  return (
    <div className="round-question outline-question outline-pick">
      <p className="game-prompt">
        Pick the outline of <strong style={nameStyle(name)}>{name}</strong>
      </p>
      <MultipleChoice
        label={`Outline of ${name}`}
        options={options}
        correctId={question.targetId}
        chosenId={feedback?.answer}
        onChoose={onAnswer}
      />
      {/* Always rendered, so screen readers announce the feedback when it appears. */}
      <p className="game-feedback" role="status" data-correct={feedback?.correct}>
        {feedback &&
          (feedback.correct
            ? `Correct: ${name}.`
            : `Not quite: you picked ${countryName(data, feedback.answer)}.`)}
      </p>
    </div>
  );
}

export default OutlinePickPlay;
