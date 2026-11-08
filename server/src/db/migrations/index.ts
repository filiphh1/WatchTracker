import { m001 } from './001-users-sessions-tokens.js';
import { m002 } from './002-tmdb-cache.js';

export interface Migration {
  version: number;
  name: string;
  up: string;
}

/** All migrations, in order. Add new ones at the end. */
export const migrations: Migration[] = [m001, m002];
