import { THEME_CHOICES, useTheme, type ThemeChoice } from '../settings/theme';
import ChipPicker from '../ui/ChipPicker';

const LABELS: Record<ThemeChoice, string> = {
  day: 'Day',
  night: 'Night',
  device: 'Like my device',
};

const OPTIONS = THEME_CHOICES.map((value) => ({ value, label: LABELS[value] }));

/** The theme setting, in the footer of every page, next to the animation setting. */
function ThemeSetting() {
  const { choice, setChoice } = useTheme();
  return (
    <ChipPicker
      legend="Theme"
      name="theme"
      options={OPTIONS}
      checked={choice}
      onChoose={(value) => setChoice(value as ThemeChoice)}
      className="footer-setting"
    />
  );
}

export default ThemeSetting;
