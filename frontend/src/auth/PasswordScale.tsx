import ScaleBar from '../ui/ScaleBar';
import { PASSWORD_MIN_LENGTH } from './rules';

/**
 * Under a new-password field (ADR 0018): a scale bar with a segment per character up to
 * the minimum, hatched while too short and solid green once long enough. Counts like
 * `newPasswordProblem`. Hidden from screen readers: the field's hint says the rule.
 */
export function PasswordScale({ password }: { password: string }) {
  const typed = Math.min(password.length, PASSWORD_MIN_LENGTH);
  const left = PASSWORD_MIN_LENGTH - typed;
  return (
    <div className="password-scale" aria-hidden="true">
      <ScaleBar
        segments={Array.from({ length: PASSWORD_MIN_LENGTH }, (_, i) =>
          i < typed ? 'filled' : 'empty',
        )}
        complete={left === 0}
      />
      <span className="password-scale-label">
        {left === 0 ? 'Long enough ✓' : `${left} more character${left === 1 ? '' : 's'}`}
      </span>
    </div>
  );
}
