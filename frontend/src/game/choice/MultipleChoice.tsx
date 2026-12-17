import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import './MultipleChoice.css';

export interface ChoiceOption {
  /** What is answered when it is picked, e.g. a country id. */
  id: string;
  /** The option's text, and its accessible name once the question is answered. */
  label: string;
  /**
   * Optional: shown instead of the label, e.g. a flag (ADR 0008). The label is then
   * shown below it once the question is answered.
   */
  content?: ReactNode;
  /**
   * Optional: the accessible name while asking, when the label would give the answer
   * away, e.g. "Flag 2" for a flag whose label is its country. An option with `content`
   * and no `askingLabel` is "Option 2" while asking.
   */
  askingLabel?: string;
}

interface MultipleChoiceProps {
  /** Names the group for screen readers, e.g. "Capital of Norway". */
  label: string;
  options: readonly ChoiceOption[];
  /** The right option's id; only shown once the question is answered. */
  correctId: string;
  /** The option the player picked, while its feedback is shown; undefined while asking. */
  chosenId: string | undefined;
  onChoose: (id: string) => void;
}

type OptionState = 'open' | 'correct' | 'wrong' | 'other';

/**
 * Shared multiple-choice input (ADR 0007): one button per option, picked by click,
 * Enter or Space, or its number key. After the answer, the right option and a wrong
 * pick are marked with ✓/✗ in their key and in their name, not only colour (ADR 0005). The first option has
 * `data-autofocus`, so each question starts with focus on the choices.
 */
function MultipleChoice({ label, options, correctId, chosenId, onChoose }: MultipleChoiceProps) {
  const answered = chosenId !== undefined;
  // The option an Enter or Space press started on. It answers on release, not on press:
  // after the answer, focus moves to "Next question", which would otherwise get the
  // auto-repeat of a held key and skip the feedback. A release whose press happened on
  // "Next" (focus came here in between) is ignored for the same reason.
  const pressed = useRef<{ key: string; id: string } | null>(null);

  const choose = (id: string) => {
    if (!answered) onChoose(id);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const optionId = (event.target as HTMLElement).dataset.optionId;
    if ((event.key === 'Enter' || event.key === ' ') && optionId !== undefined) {
      event.preventDefault(); // no native click; see `pressed`
      if (!event.repeat) pressed.current = { key: event.key, id: optionId };
      return;
    }
    const number = Number(event.key);
    if (Number.isInteger(number) && number >= 1 && number <= options.length && !event.repeat) {
      event.preventDefault();
      choose(options[number - 1].id);
    }
  };

  const handleKeyUp = (event: KeyboardEvent<HTMLDivElement>) => {
    const press = pressed.current;
    if (!press || event.key !== press.key) return;
    pressed.current = null;
    event.preventDefault();
    if ((event.target as HTMLElement).dataset.optionId === press.id) choose(press.id);
  };

  const stateOf = (id: string): OptionState => {
    if (!answered) return 'open';
    if (id === correctId) return 'correct';
    return id === chosenId ? 'wrong' : 'other';
  };

  const media = options.some((option) => option.content !== undefined);

  /** Spelled out, since adjacent spans can run together ("OsloRight answer"). */
  const accessibleName = (
    option: ChoiceOption,
    index: number,
    mark: string | null,
  ): string | undefined => {
    if (!answered) {
      // A picture's alt is empty, so a picture option always needs a name of its own.
      return (
        option.askingLabel ?? (option.content !== undefined ? `Option ${index + 1}` : undefined)
      );
    }
    if (mark) return `${option.label}, ${mark.toLowerCase()}`;
    return option.content !== undefined ? option.label : undefined;
  };

  return (
    <div
      className={media ? 'choices choices--media' : 'choices'}
      role="group"
      aria-label={label}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
    >
      {options.map((option, i) => {
        const state = stateOf(option.id);
        const mark =
          state === 'wrong' || (state === 'correct' && option.id === chosenId)
            ? 'Your answer'
            : state === 'correct'
              ? 'Right answer'
              : null;
        // It becomes ✓ or ✗ once answered; the accessible name says it in words
        // (`accessibleName`), so it isn't shown by colour alone.
        const key = (
          <span className="choice-key" aria-hidden="true">
            {state === 'correct' ? '✓' : state === 'wrong' ? '✗' : i + 1}
          </span>
        );
        return (
          <button
            key={option.id}
            type="button"
            className={`choice choice--${state}${option.id === chosenId ? ' choice--picked' : ''}`}
            data-option-id={option.id}
            data-autofocus={i === 0 || undefined}
            // Not `disabled`: that would drop the buttons from the reading order, and
            // the marks below must stay readable.
            aria-disabled={answered || undefined}
            aria-label={accessibleName(option, i, mark)}
            // Mouse, touch and screen readers' own clicks (keys are handled above).
            onClick={() => choose(option.id)}
          >
            {option.content !== undefined ? (
              <>
                <span className="choice-picture">
                  {key}
                  {option.content}
                </span>
                {/* Its line is always there, so nothing below moves when it fills. */}
                <span className="choice-label">{answered ? option.label : '\u00a0'}</span>
              </>
            ) : (
              <>
                {key}
                <span className="choice-label">{option.label}</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default MultipleChoice;
