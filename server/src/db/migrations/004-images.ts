import type { Migration } from './index.js';

// User-uploaded images. Only the storage key is kept in the database; the files live in
// DATA_DIR/uploads and are served by an authorised route.
export const m004: Migration = {
  version: 4,
  name: 'avatar and custom cover images',
  up: `
    ALTER TABLE users ADD COLUMN avatar_key TEXT;
    ALTER TABLE tracked_items ADD COLUMN custom_cover_key TEXT;
  `,
};
