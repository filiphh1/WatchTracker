import type { AuthUser } from '../repositories/user-repository.js';

declare global {
  namespace Express {
    interface Request {
      /** Set by the session middleware when the request carries a valid login cookie. */
      user?: AuthUser;
      /** HMAC of the session token of this request (used by logout). */
      sessionId?: string;
    }
  }
}

export {};
