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
  className?: string;
}

/** A choice of one, as radio buttons drawn as a row of chips (the menu's region choice). */
function ChipPicker({ legend, name, options, checked, onChoose, className }: ChipPickerProps) {
  return (
    <fieldset className={className ? `chip-picker ${className}` : 'chip-picker'}>
      <legend className="chip-picker-legend">{legend}</legend>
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
