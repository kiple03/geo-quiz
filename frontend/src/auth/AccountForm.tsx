import { useEffect, useId, useRef, useState, type ComponentProps, type FormEvent } from 'react';
import Glide from '../ui/Glide';
import { ApiError } from '../data/api';
import './auth.css';
import { fieldMessage, formErrorsFrom } from './formErrors';
import { PasswordScale } from './PasswordScale';

type InputProps = Omit<ComponentProps<'input'>, 'id' | 'value' | 'onChange'>;

export interface FormField<F extends string> {
  name: F;
  label: string;
  /** Starts the field's error messages: "Password" + "is wrong." Defaults to the label. */
  errorLabel?: string;
  /** The field's name in the API's `errors`, when it differs from `name`. */
  apiName?: string;
  /** Shown under the label, e.g. the password rules. */
  hint?: string;
  /** A new password: show how far it is from long enough (`PasswordScale`). */
  passwordScale?: boolean;
  input: InputProps;
}

export type FieldValues<F extends string> = Record<F, string>;
type FieldErrors<F extends string> = Partial<Record<F, string>>;

interface AccountFormProps<F extends string> {
  fields: readonly FormField<F>[];
  submitLabel: string;
  /** The button text while the request runs, e.g. "Sending…". */
  pendingLabel: string;
  /** Announced while the request runs. */
  pendingNote: string;
  danger?: boolean;
  /** Checks the input before sending; messages follow the error label ("is required"). */
  validate: (values: FieldValues<F>) => FieldErrors<F>;
  submit: (values: FieldValues<F>) => Promise<unknown>;
  /** After success. The fields are emptied unless the form is unmounted. */
  onDone?: (values: FieldValues<F>) => void;
  /**
   * An error the caller shows in its own way (e.g. an expired link): return true. Others
   * show on their field, or above the form.
   */
  onError?: (error: unknown) => boolean;
  /** The API answered 401: the session ended. Without it, a 401 shows above the form. */
  onSessionEnded?: () => void;
  /** The request starts (true) and has its answer (false), e.g. to keep the form open. */
  onPendingChange?: (pending: boolean) => void;
}

/**
 * A small account form (ADR 0017): fields, one button, errors that work like
 * `CredentialsForm`'s. A field error is linked to its input (`aria-describedby`) and the
 * first one is focused; any other error is focused above the form, so a screen reader
 * reads it. The button stays focusable while the request runs.
 */
export function AccountForm<F extends string>({
  fields,
  submitLabel,
  pendingLabel,
  pendingNote,
  danger = false,
  validate,
  submit,
  onDone,
  onError,
  onSessionEnded,
  onPendingChange,
}: AccountFormProps<F>) {
  const id = useId();
  const empty = () => Object.fromEntries(fields.map((field) => [field.name, ''])) as FieldValues<F>;
  const [values, setValues] = useState<FieldValues<F>>(empty);
  const [errors, setErrors] = useState<{ fields: FieldErrors<F>; form?: string }>({
    fields: {},
  });
  const [pending, setPending] = useState(false);
  // Bumped after each failed attempt, so focus moves even if the errors are the same.
  const [attempt, setAttempt] = useState(0);
  const inputs = useRef<Partial<Record<F, HTMLInputElement | null>>>({});
  const formError = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (attempt === 0) return;
    const first = fields.find((field) => errors.fields[field.name]);
    if (first) inputs.current[first.name]?.focus();
    else formError.current?.focus();
    // Only after a failed attempt; `fields` is a new array on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, errors]);

  function fail(next: { fields: FieldErrors<F>; form?: string }) {
    setErrors(next);
    setAttempt((n) => n + 1);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const invalid = validate(values);
    if (Object.keys(invalid).length > 0) return fail({ fields: invalid });

    setPending(true);
    onPendingChange?.(true);
    setErrors({ fields: {} });
    try {
      await submit(values);
    } catch (error) {
      setPending(false);
      onPendingChange?.(false);
      if (onError?.(error)) return;
      if (error instanceof ApiError && error.status === 401 && onSessionEnded) {
        return onSessionEnded();
      }
      return fail(errorsFrom(error));
    }
    setPending(false);
    onPendingChange?.(false);
    setValues(empty());
    onDone?.(values);
  }

  /** The server's field errors on their fields; anything else above the form. */
  function errorsFrom(error: unknown): { fields: FieldErrors<F>; form?: string } {
    const found: FieldErrors<F> = {};
    if (error instanceof ApiError && error.reachedApi) {
      for (const field of fields) {
        const message = error.fieldErrors[field.apiName ?? field.name];
        if (message) found[field.name] = message;
      }
    }
    if (Object.keys(found).length > 0) return { fields: found };
    return { fields: {}, form: formErrorsFrom(error).form };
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
      {fields.map((field) => {
        const inputId = `${id}-${field.name}`;
        const error = errors.fields[field.name];
        const describedBy = [error && `${inputId}-error`, field.hint && `${inputId}-hint`]
          .filter(Boolean)
          .join(' ');
        return (
          <div className="field" key={field.name}>
            <label htmlFor={inputId}>{field.label}</label>
            {field.hint && (
              <p id={`${inputId}-hint`} className="field-hint">
                {field.hint}
              </p>
            )}
            <input
              ref={(element) => {
                inputs.current[field.name] = element;
              }}
              id={inputId}
              spellCheck={false}
              value={values[field.name]}
              onChange={(event) =>
                setValues((current) => ({ ...current, [field.name]: event.target.value }))
              }
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy || undefined}
              {...field.input}
            />
            {field.passwordScale && <PasswordScale password={values[field.name]} />}
            <Glide>
              {error && (
                <p id={`${inputId}-error`} className="field-error">
                  {fieldMessage(field.errorLabel ?? field.label, error)}
                </p>
              )}
            </Glide>
          </div>
        );
      })}
      <div>
        <button
          type="submit"
          className={`button ${danger ? 'button--danger' : 'button--primary'}`}
          aria-disabled={pending ? true : undefined}
        >
          {pending ? pendingLabel : submitLabel}
        </button>
      </div>
      {/* Not role="status": the game screens use that for their answer feedback. */}
      <p aria-live="polite" className="visually-hidden">
        {pending ? pendingNote : ''}
      </p>
    </form>
  );
}
