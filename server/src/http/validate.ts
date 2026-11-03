import type { z } from 'zod';
import { badRequest } from './errors.js';

/** Parses untrusted input with a zod schema; on failure throws 400 with one message per field. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.') || '_';
    fields[key] ??= issue.message;
  }
  throw badRequest(Object.values(fields)[0] ?? 'Invalid input', fields);
}
