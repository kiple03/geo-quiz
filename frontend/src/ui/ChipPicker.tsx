import { useId, type ReactNode } from 'react';
import './ChipPicker.css';

export interface ChipOption {
  value: string;
  label: string;
}

interface ChipPickerProps {
  legend: string;
  /** The radio group's name; unique on the page. */
  name: string;
  options: readonly ChipOption[];
  /** The chosen value; null checks none (e.g. a URL with a choice the picker can't show). */
  checked: string | null;
  onChoose: (value: string) => void;
  /** A note under the legend, which also describes the group to screen readers. */
  hint?: ReactNode;
  className?: string;
}

/** A choice of one, as radio buttons drawn as a row of chips (the menu's region choice). */
function ChipPicker({
  legend,
  name,
  options,
  checked,
  onChoose,
  hint,
  className,
}: ChipPickerProps) {
  const hintId = useId();
  return (
    <fieldset
      className={className ? `chip-picker ${className}` : 'chip-picker'}
      aria-describedby={hint === undefined ? undefined : hintId}
    >
      <legend className="chip-picker-legend">{legend}</legend>
      {hint !== undefined && (
        <p id={hintId} className="chip-picker-hint note">
          {hint}
        </p>
      )}
      <div className="chip-picker-options">
        {options.map(({ value, label }) => (
          <label key={value} className="chip-option">
            <input
              type="radio"
              name={name}
              value={value}
              checked={checked === value}
              onChange={() => onChoose(value)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default ChipPicker;
