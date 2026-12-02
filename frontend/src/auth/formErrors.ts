import { ApiError } from '../data/api';
import type { Field, FieldErrors } from './rules';

export interface FormErrors {
  fields: FieldErrors;
  /** An error about the whole form, e.g. a wrong password or the server being down. */
  form?: string;
}

export const NO_ERRORS: FormErrors = { fields: {} };

const FIELDS: readonly Field[] = ['username', 'password'];

/**
 * What a failed login or registration shows. The server's problem details are written
 * for players, so they are shown as they are: field errors next to their input, the rest
 * (401 wrong password, 503 database down, 500 bug) above the form. An answer that
 * didn't come from the API says the server can't be reached, never "wrong password".
 */
export function formErrorsFrom(error: unknown): FormErrors {
  if (!(error instanceof ApiError)) return { fields: {}, form: 'Something went wrong. Try again.' };
  if (!error.reachedApi) return { fields: {}, form: error.message };
  const fields: FieldErrors = {};
  for (const field of FIELDS) {
    const message = error.fieldErrors[field];
    if (message) fields[field] = message;
  }
  // Field errors explain themselves; the detail only adds "Some fields are invalid".
  return Object.keys(fields).length > 0 ? { fields } : { fields, form: error.message };
}

/** "Username" + "is taken" -> "Username is taken." */
export function fieldMessage(label: string, message: string): string {
  return `${label} ${message.replace(/\.$/, '')}.`;
}
