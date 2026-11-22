// Consistent backup of the database while the app is running (SQLite's online backup API).
//   Docker:  docker exec watchtracker node server/dist/backup.js
//   Result:  DATA_DIR/backups/watchtracker-YYYY-MM-DD-HHMM.db  (copy it off the server!)
// Uploaded images are plain files in DATA_DIR/uploads; back that folder up as well.
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { loadConfig } from './config.js';

const config = loadConfig({ ...process.env, NODE_ENV: 'development' }); // only paths are needed
const dir = path.join(config.dataDir, 'backups');
fs.mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().slice(0, 16).replace('T', '-').replace(':', '');
const target = path.join(dir, `watchtracker-${stamp}.db`);

const db = new Database(config.dbPath, { readonly: true, fileMustExist: true });
db.backup(target)
  .then(() => {
    db.close();
    console.log(`Backup written to ${target}`);
  })
  .catch((err: unknown) => {
    console.error('Backup failed:', err);
    process.exit(1);
  });
