import BackLine from '../app/BackLine';
import { MOTION_CHOICES, useMotion, type MotionChoice } from '../settings/motion';
import { SPEEDRUN_CHOICES, useSpeedrun, type SpeedrunChoice } from '../settings/speedrun';
import { THEME_CHOICES, useTheme, type ThemeChoice } from '../settings/theme';
import ChipPicker from '../ui/ChipPicker';
import { MotionSample, SpeedrunSample, ThemeSample } from './settings/KeySamples';
import './SettingsScreen.css';
import PageTitle from '../ui/PageTitle';
import { pageTitle } from '../ui/titles';

const THEME_LABELS: Record<ThemeChoice, string> = {
  day: 'Day',
  night: 'Night',
  device: 'Like my device',
};

const MOTION_LABELS: Record<MotionChoice, string> = {
  device: 'Like my device',
  on: 'On',
  off: 'Off',
};

const SPEEDRUN_LABELS: Record<SpeedrunChoice, string> = {
  off: 'Off',
  on: 'On',
};

const options = <T extends string>(choices: readonly T[], labels: Record<T, string>) =>
  choices.map((value) => ({ value, label: labels[value] }));

/**
 * The settings page (ADR 0026), linked from the header for everyone: theme, animations
 * and speedrun, kept in this browser, so no account is needed. Laid out as the atlas's
 * key: each entry with a small sample beside it (`settings/KeySamples`). A choice
 * applies as it is picked.
 */
function SettingsScreen() {
  const theme = useTheme();
  const motion = useMotion();
  const speedrun = useSpeedrun();
  return (
    <section className="settings-screen">
      <PageTitle title={pageTitle('Settings')} />
      <BackLine />
      <h1>Settings</h1>
      <p className="note settings-lede">
        Kept in this browser, for every round you play here. No account needed.
      </p>
      <div className="settings-key">
        <p className="settings-key-caption" aria-hidden="true">
          Key
        </p>
        <div className="settings-entry">
          <ThemeSample choice={theme.choice} />
          <ChipPicker
            legend="Theme"
            name="theme"
            options={options(THEME_CHOICES, THEME_LABELS)}
            checked={theme.choice}
            onChoose={(value) => theme.setChoice(value as ThemeChoice)}
            hint="Day is the atlas as printed; night is the same page under a lamp."
            className="settings-choice"
          />
        </div>
        <div className="settings-entry">
          <MotionSample choice={motion.choice} />
          <ChipPicker
            legend="Animations"
            name="motion"
            options={options(MOTION_CHOICES, MOTION_LABELS)}
            checked={motion.choice}
            onChoose={(value) => motion.setChoice(value as MotionChoice)}
            hint="Pins dropping, borders inking in, maps gliding. Off shows every map finished at once."
            className="settings-choice"
          />
        </div>
        <div className="settings-entry">
          <SpeedrunSample choice={speedrun.choice} moving={motion.enabled} />
          <ChipPicker
            legend="Speedrun"
            name="speedrun"
            options={options(SPEEDRUN_CHOICES, SPEEDRUN_LABELS)}
            checked={speedrun.choice}
            onChoose={(value) => speedrun.setChoice(value as SpeedrunChoice)}
            hint="After a right answer, the next question comes by itself after a second. Wrong answers still wait for Next. Your time stops while an answer shows, so scores and leaderboards are the same either way."
            className="settings-choice"
          />
        </div>
      </div>
    </section>
  );
}

export default SettingsScreen;
