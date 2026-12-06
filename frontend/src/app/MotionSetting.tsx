import ChipPicker from '../screens/ChipPicker';
import { MOTION_CHOICES, useMotion, type MotionChoice } from '../settings/motion';

const LABELS: Record<MotionChoice, string> = {
  device: 'Device setting',
  on: 'On',
  off: 'Off',
};

const OPTIONS = MOTION_CHOICES.map((value) => ({ value, label: LABELS[value] }));

/**
 * The animation setting, in the footer of every page, so it is there for players who
 * aren't logged in too (ADR 0018, Motion).
 */
function MotionSetting() {
  const { choice, setChoice } = useMotion();
  return (
    <ChipPicker
      legend="Animations"
      name="motion"
      options={OPTIONS}
      checked={choice}
      onChoose={(value) => setChoice(value as MotionChoice)}
      className="motion-setting"
    />
  );
}

export default MotionSetting;
