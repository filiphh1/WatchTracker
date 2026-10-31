// Minimal logger: one line per message, with a level and an ISO timestamp.
// Never pass secrets (passwords, tokens, keys, cookies) to it.
type Level = 'debug' | 'info' | 'warn' | 'error';
const order: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const minLevel: Level =
  process.env.NODE_ENV === 'test' ? 'error' : process.env.NODE_ENV === 'production' ? 'info' : 'debug';

function write(level: Level, message: string, extra?: unknown): void {
  if (order[level] < order[minLevel]) return;
  const line = `${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} ${message}`;
  const out = level === 'error' || level === 'warn' ? console.error : console.log;
  if (extra === undefined) out(line);
  else out(line, extra instanceof Error ? (extra.stack ?? extra.message) : extra);
}

export const logger = {
  debug: (m: string, x?: unknown) => write('debug', m, x),
  info: (m: string, x?: unknown) => write('info', m, x),
  warn: (m: string, x?: unknown) => write('warn', m, x),
  error: (m: string, x?: unknown) => write('error', m, x),
};
