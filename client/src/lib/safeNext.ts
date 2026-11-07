/** The "?next=" target after login: only paths on this site, never an absolute URL (open-redirect protection). */
export function safeNext(next: string | null): string {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/';
}
