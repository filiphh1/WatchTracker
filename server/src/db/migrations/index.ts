import { m001 } from './001-users-sessions-tokens.js';

export interface Migration {
  version: number;
  name: string;
  up: string;
}

/** All migrations, in order. Add new ones at the end. */
export const migrations: Migration[] = [m001];
