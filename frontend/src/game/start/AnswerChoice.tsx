import ChipPicker from '../../ui/ChipPicker';
import type { AnswerMethod } from '../engine/types';
import type { GameMode } from '../modes/types';
import { ANSWER_METHOD_LABELS } from '../settings';
import './AnswerChoice.css';

interface AnswerChoiceProps {
  mode: GameMode;
  answerMethod: AnswerMethod;
  onChoose: (method: AnswerMethod) => void;
}

/**
 * The "Answer by" row, on start screens and leaderboards. A game with one method says so
 * in the same place, so the rows below don't move when the game changes (ADR 0040).
 */
function AnswerChoice({ mode, answerMethod, onChoose }: AnswerChoiceProps) {
  const methods = mode.answerMethods;
  if (methods.length === 1) {
    return (
      <div className="answer-only">
        <p className="chip-picker-legend">Answer by</p>
        <p className="note">{ANSWER_METHOD_LABELS[methods[0]]}, the only way for this question</p>
      </div>
    );
  }
  return (
    <ChipPicker
      legend="Answer by"
      name="answer"
      options={methods.map((method) => ({ value: method, label: ANSWER_METHOD_LABELS[method] }))}
      checked={answerMethod}
      onChoose={(value) => onChoose(value as AnswerMethod)}
    />
  );
}

export default AnswerChoice;
