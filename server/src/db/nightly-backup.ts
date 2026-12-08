// Nightly consistent copy of the database (SQLite's online backup API). File-level backups of DATA_DIR, such as
// Home Assistant's, may catch the live database mid-write; this copy in DATA_DIR/backups is always restorable.
// Manual backups (`node server/dist/backup.js`, named watchtracker-…) are never pruned.
import fs from 'node:fs';
import path from 'node:path';
import type { Db } from './connection.js';

const NIGHTLY = /^nightly-\d{4}-\d{2}-\d{2}\.db$/;

/**
 * Writes `backups/nightly-<day>.db` unless it already exists (so a restart does not repeat it), then keeps only
 * the newest `keep` nightly copies. Returns the file written, or null when today's copy was already there.
 */
export async function nightlyBackup(db: Db, dataDir: string, day: string, keep = 7): Promise<string | null> {
  const dir = path.join(dataDir, 'backups');
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, `nightly-${day}.db`);
  let written: string | null = null;
  if (!fs.existsSync(target)) {
    // Written under another name first, so a crash never leaves a half copy that looks complete.
    const partial = `${target}.partial`;
    await db.backup(partial);
    fs.renameSync(partial, target);
    written = target;
  }
  const old = fs
    .readdirSync(dir)
    .filter((f) => NIGHTLY.test(f))
    .sort()
    .reverse()
    .slice(keep);
  for (const f of old) fs.rmSync(path.join(dir, f));
  return written;
}
