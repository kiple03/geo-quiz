import type { ChipOption } from '../../ui/ChipPicker';
import Ink from '../../ui/Ink';
import './DrawnChoice.css';

export interface DrawnChoiceProps {
  /** What is chosen, for screen readers only: the options say it by themselves. */
  legend: string;
  /** The radio group's name; unique on the page. */
  name: string;
  options: readonly ChipOption[];
  checked: string;
  onChoose: (value: string) => void;
}

/** A choice of one as drawn buttons side by side, the chosen one filled with ink (ADR 0063). */
export default function DrawnChoice({
  legend,
  name,
  options,
  checked,
  onChoose,
}: DrawnChoiceProps) {
  return (
    <fieldset className="drawn-choice">
      <legend className="visually-hidden">{legend}</legend>
      {options.map(({ value, label }, i) => (
        <label key={value}>
          <input
            type="radio"
            className="visually-hidden"
            name={name}
            value={value}
            checked={checked === value}
            onChange={() => onChoose(value)}
          />
          <span className="drawn-choice-option ink-holder ink-holder--box">
            <Ink kind="box" seed={name.length * 5 + i + 2} />
            {label}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
