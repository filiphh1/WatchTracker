// An HttpError carries the status code and a message that is safe to show to the user.
// Routes and services throw it; the error middleware in app.ts turns it into a JSON reply.
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
    public readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export const badRequest = (msg: string, fields?: Record<string, string>) =>
  new HttpError(400, msg, 'BAD_REQUEST', fields);
export const unauthorized = (msg = 'Not logged in') => new HttpError(401, msg, 'UNAUTHORIZED');
export const forbidden = (msg = 'Forbidden', code = 'FORBIDDEN') => new HttpError(403, msg, code);
/** Also used for resources that exist but belong to someone else, so ids cannot be probed. */
export const notFound = (msg = 'Not found') => new HttpError(404, msg, 'NOT_FOUND');
export const conflict = (msg: string, fields?: Record<string, string>) =>
  new HttpError(409, msg, 'CONFLICT', fields);
