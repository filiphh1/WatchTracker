// Thin wrapper around fetch for the WatchTracker API: JSON in/out, cookies included,
// and every non-2xx reply turned into an ApiRequestError with the server's message and field errors.
import type { ApiError } from '@watchtracker/shared';

export class ApiRequestError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
    public readonly fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export async function api<T = unknown>(method: Method, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      // FormData (file uploads) sets its own multipart Content-Type; everything else is JSON.
      headers: body === undefined || body instanceof FormData ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiRequestError(0, 'Cannot reach the server. Check your connection.', 'NETWORK');
  }
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => ({}))) as unknown;
  if (!res.ok) {
    const err = data as Partial<ApiError>;
    throw new ApiRequestError(
      res.status,
      err.error ?? `Request failed (${res.status})`,
      err.code,
      err.fields,
    );
  }
  return data as T;
}

export const get = <T>(path: string) => api<T>('GET', path);
export const post = <T>(path: string, body?: unknown) => api<T>('POST', path, body ?? {});
export const patch = <T>(path: string, body: unknown) => api<T>('PATCH', path, body);
export const put = <T>(path: string, body: unknown) => api<T>('PUT', path, body);
export const del = <T>(path: string) => api<T>('DELETE', path);

/** Uploads one image in the form field "image" (PUT). */
export function uploadImage<T>(path: string, file: File) {
  const form = new FormData();
  form.append('image', file);
  return api<T>('PUT', path, form);
}
