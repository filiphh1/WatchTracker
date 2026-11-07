// Minimal form state: values, per-field errors and one general error. Validates with the same
// zod schema the server uses, and also shows the server's field errors if it still rejects the input.
import { useState, type ChangeEvent, type FormEvent } from 'react';
import type { z } from 'zod';
import { ApiRequestError } from '../api/client';

export function useForm<S extends z.ZodObject>(schema: S, initial: z.input<S>) {
  const [values, setValues] = useState<z.input<S>>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const field = (name: keyof z.input<S> & string) => ({
    name,
    id: name,
    value: String(values[name] ?? ''),
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      setValues((v) => ({ ...v, [name]: e.target.value }));
      if (errors[name]) setErrors(({ [name]: _gone, ...rest }) => rest);
    },
    error: errors[name],
  });

  /** Wraps a submit handler: validates first, then maps API errors onto the form. */
  const onSubmit = (handler: (data: z.output<S>) => Promise<void>) => async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    try {
      await handler(parsed.data);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setErrors(err.fields);
        if (Object.keys(err.fields).length === 0) setFormError(err.message);
      } else {
        setFormError('Something went wrong. Please try again.');
      }
    }
  };

  return { values, setValues, errors, formError, setFormError, field, onSubmit };
}
