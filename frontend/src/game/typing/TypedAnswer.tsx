import { useId, useRef, useState, type KeyboardEvent } from 'react';
import type { AnswerRecord } from '../engine/types';
import { TYPED_MAX_LENGTH } from './typedKey';
import './TypedAnswer.css';

interface TypedAnswerProps {
  /** The field's label, e.g. "Capital of Norway". */
  label: string;
  /** The answer while its feedback is shown; undefined while asking. */
  feedback: AnswerRecord | undefined;
  /** The right spelling, shown under a wrong answer. */
  rightAnswer: string;
  onAnswer: (text: string) => void;
}

/**
 * Answering by typing (ADRs 0018, 0022): one field and an Answer button; Enter answers.
 * The field has `data-autofocus`, so each question starts in it. Once answered the
 * field keeps the text: green when right; struck through when wrong, with the right
 * spelling in a green box under it. That box's space is always there, so nothing moves.
 */
function TypedAnswer({ label, feedback, rightAnswer, onAnswer }: TypedAnswerProps) {
  const [text, setText] = useState('');
  const inputId = useId();
  const answered = feedback !== undefined;
  // Enter answers on release, not on press, like the options (MultipleChoice): after the
  // answer, focus moves to "Next question", which would otherwise get the auto-repeat of
  // a held key and skip the feedback.
  const pressed = useRef(false);

  const answer = () => {
    // An empty field is no answer: a stray Enter shouldn't cost the question.
    if (answered || text.trim() === '') return;
    onAnswer(text);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (!event.repeat) pressed.current = true;
  };

  const handleKeyUp = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || !pressed.current) return;
    pressed.current = false;
    answer();
  };

  const state = !feedback ? 'open' : feedback.correct ? 'right' : 'wrong';
  return (
    <div className={`typed-answer typed-answer--${state}`}>
      <form
        className="typed-answer-form"
        data-over-map="top"
        onSubmit={(event) => {
          event.preventDefault();
          answer();
        }}
      >
        <label htmlFor={inputId} className="visually-hidden">
          {label}
        </label>
        <input
          id={inputId}
          className="typed-answer-field"
          type="text"
          value={answered ? (feedback.typed ?? text) : text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
          readOnly={answered}
          maxLength={TYPED_MAX_LENGTH}
          // The letters must be right, so the phone mustn't "correct" a name.
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="words"
          spellCheck={false}
          enterKeyHint="go"
          aria-describedby={answered ? undefined : `${inputId}-hint`}
          data-autofocus
        />
        {/* Kept once answered, but invisible (so not focusable or read either): its
            space stays, so the field doesn't widen. */}
        <button
          type="submit"
          className="button button--primary typed-answer-button"
          disabled={answered}
        >
          Answer
        </button>
      </form>
      <div className="typed-answer-below" data-over-map="top">
        {state === 'wrong' ? (
          // The feedback sentence says it for screen readers.
          <p className="typed-answer-fix" aria-hidden="true">
            <span className="typed-answer-fix-mark">✓</span> {rightAnswer}
          </p>
        ) : (
          <p id={`${inputId}-hint`} className="typed-answer-hint note">
            {answered ? '' : 'Spelling counts, but not accents, hyphens or capital letters.'}
          </p>
        )}
      </div>
    </div>
  );
}

export default TypedAnswer;
