import type { AuthUser } from '../repositories/user-repository.js';

declare global {
  namespace Express {
    interface Request {
      /** Set by the session middleware when the request carries a valid login cookie. */
      user?: AuthUser;
      /** HMAC of the session token of this request (used by logout). */
      sessionId?: string;
      /** Set by the ownItem middleware: a tracked item id that belongs to req.user. */
      trackedItemId?: number;
      /** Set by the ownUniverse middleware: a universe id that belongs to req.user. */
      universeId?: number;
    }
  }
}

export {};
