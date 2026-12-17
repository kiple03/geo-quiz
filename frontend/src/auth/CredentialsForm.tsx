import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import Glide from '../ui/Glide';
import { useLocation, useNavigate } from 'react-router';
import type { Credentials } from '../data/auth';
import './auth.css';
import { fieldMessage, formErrorsFrom, NO_ERRORS, type FormErrors } from './formErrors';
import { PasswordScale } from './PasswordScale';
import { BACK_FROM_AUTH, returnTo } from './returnTo';
import type { Field, FieldErrors } from './rules';

interface CredentialsFormProps {
  submitLabel: string;
  /** The button text while the request runs, e.g. "Logging in…". */
  pendingLabel: string;
  /** `current-password` to log in, `new-password` to register (for password managers). */
  passwordAutoComplete: 'current-password' | 'new-password';
  /** Shown under each input, e.g. the account rules when registering. */
  hints?: Partial<Record<Field, string>>;
  /** Fills in the username, e.g. after a password reset. */
  initialUsername?: string;
  /** Checks the input before sending; the server checks it again. */
  validate: (credentials: Credentials) => FieldErrors;
  submit: (credentials: Credentials) => Promise<unknown>;
  /** As the player types, e.g. to grow their island on Register. */
  onValuesChange?: (credentials: Credentials) => void;
  /** The server turned the attempt down (e.g. a wrong password), or couldn't be reached. */
  onRejected?: () => void;
}

const LABELS: Record<Field, string> = { username: 'Username', password: 'Password' };
const FIELDS: readonly Field[] = ['username', 'password'];

/**
 * The username and password form shared by the login and register screens. Errors are
 * linked to their input (`aria-describedby`), and focus moves to the first one, so a
 * screen reader reads it. After success it goes back to where the player came from.
 */
export function CredentialsForm({
  submitLabel,
  pendingLabel,
  passwordAutoComplete,
  hints = {},
  initialUsername = '',
  validate,
  submit,
  onValuesChange,
  onRejected,
}: CredentialsFormProps) {
  const id = useId();
  const location = useLocation();
  const navigate = useNavigate();
  const [values, setValues] = useState<Credentials>({
    username: initialUsername,
    password: '',
  });
  const [errors, setErrors] = useState<FormErrors>(NO_ERRORS);
  const [pending, setPending] = useState(false);
  // Bumped after each failed attempt, so focus moves even if the errors are the same.
  const [attempt, setAttempt] = useState(0);
  const inputs = useRef<Partial<Record<Field, HTMLInputElement | null>>>({});
  const formError = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (attempt === 0) return;
    const first = FIELDS.find((field) => errors.fields[field]);
    if (first) inputs.current[first]?.focus();
    else formError.current?.focus();
  }, [attempt, errors]);

  function fail(next: FormErrors) {
    setErrors(next);
    setAttempt((n) => n + 1);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    // A stray space around the username is never meant; the password is kept as typed.
    const credentials = { username: values.username.trim(), password: values.password };
    const invalid = validate(credentials);
    if (Object.keys(invalid).length > 0) return fail({ fields: invalid });

    setPending(true);
    setErrors(NO_ERRORS);
    try {
      await submit(credentials);
    } catch (error) {
      setPending(false);
      onRejected?.();
      return fail(formErrorsFrom(error));
    }
    navigate(returnTo(location), { replace: true, state: BACK_FROM_AUTH });
  }

  return (
    <form className="credentials-form" noValidate onSubmit={handleSubmit}>
      <Glide>
        {errors.form && (
          <p ref={formError} className="form-error" tabIndex={-1}>
            {errors.form}
          </p>
        )}
      </Glide>
      {FIELDS.map((field) => {
        const inputId = `${id}-${field}`;
        const hint = hints[field];
        const error = errors.fields[field];
        const describedBy = [error && `${inputId}-error`, hint && `${inputId}-hint`]
          .filter(Boolean)
          .join(' ');
        return (
          <div className="field" key={field}>
            <label htmlFor={inputId}>{LABELS[field]}</label>
            {hint && (
              <p id={`${inputId}-hint`} className="field-hint">
                {hint}
              </p>
            )}
            <input
              ref={(element) => {
                inputs.current[field] = element;
              }}
              id={inputId}
              name={field}
              type={field === 'password' ? 'password' : 'text'}
              autoComplete={field === 'password' ? passwordAutoComplete : 'username'}
              autoCapitalize={field === 'username' ? 'none' : undefined}
              spellCheck={false}
              value={values[field]}
              onChange={(event) => {
                const next = { ...values, [field]: event.target.value };
                setValues(next);
                onValuesChange?.(next);
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy || undefined}
            />
            {field === 'password' && passwordAutoComplete === 'new-password' && (
              <PasswordScale password={values.password} />
            )}
            <Glide>
              {error && (
                <p id={`${inputId}-error`} className="field-error">
                  {fieldMessage(LABELS[field], error)}
                </p>
              )}
            </Glide>
          </div>
        );
      })}
      <div>
        {/* Stays focusable while pending (a disabled button would drop focus to the
            page); aria-disabled and the status below say that it is busy. */}
        <button
          type="submit"
          className="button button--primary"
          aria-disabled={pending ? true : undefined}
        >
          {pending ? pendingLabel : submitLabel}
        </button>
      </div>
      <p role="status" className="visually-hidden">
        {pending ? pendingLabel : ''}
      </p>
    </form>
  );
}
