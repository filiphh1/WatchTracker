import { m001 } from './001-users-sessions-tokens.js';
import { m002 } from './002-tmdb-cache.js';
import { m003 } from './003-tracking.js';
import { m004 } from './004-images.js';
import { m005 } from './005-notifications.js';
import { m006 } from './006-universes.js';
import { m007 } from './007-sequels.js';

export interface Migration {
  version: number;
  name: string;
  up: string;
}

/** All migrations, in order. Add new ones at the end. */
export const migrations: Migration[] = [m001, m002, m003, m004, m005, m006, m007];
