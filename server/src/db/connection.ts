// Opens the SQLite database. The server creates exactly one connection at start-up and passes it
// to the repositories (a Singleton by construction, but injected, so tests can use ':memory:').
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export type Db = Database.Database;

export function openDatabase(file: string): Db {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  // WAL: readers don't block the writer, and a crash cannot corrupt the file.
  if (file !== ':memory:') db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON'); // SQLite ignores FOREIGN KEY clauses unless this is on
  db.pragma('busy_timeout = 5000');
  db.pragma('synchronous = NORMAL');
  return db;
}
