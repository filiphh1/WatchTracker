// A small CSV reader/writer (RFC 4180): fields may be quoted; a quote inside a quoted field is written
// twice (""), and quoted fields may contain commas and line breaks. Pure functions, easy to test.
import type { EpisodeKey } from './show-progress.js';

/** Parses CSV text into rows of fields. Handles CRLF/LF line ends and a leading byte-order mark (Excel). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const input = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < input.length; i++) {
    const c = input[i]!;
    if (quoted) {
      if (c === '"' && input[i + 1] === '"') {
        field += '"'; // "" inside quotes = one quote character
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        field += c;
      }
    } else if (c === '"' && field === '') {
      quoted = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && input[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += c;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  // Ignore completely empty lines.
  return rows.filter((r) => r.some((f) => f.trim() !== ''));
}

/**
 * One CSV field. Cells starting with = + - @ are prefixed with ' so spreadsheet programs show them as text
 * instead of running them as formulas ("CSV injection").
 */
export function csvField(value: string | number | null | undefined): string {
  let s = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  return [header, ...rows].map((r) => r.map(csvField).join(',')).join('\r\n') + '\r\n';
}

// ---- compact episode lists: "S1E1-7 S2E1-3 S2E5" ----

export function formatEpisodes(episodes: EpisodeKey[]): string {
  const sorted = [...episodes].sort((a, b) => a.season - b.season || a.episode - b.episode);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length;) {
    const start = sorted[i]!;
    let end = start;
    while (
      sorted[i + 1] &&
      sorted[i + 1]!.season === start.season &&
      sorted[i + 1]!.episode === end.episode + 1
    ) {
      end = sorted[++i]!;
    }
    parts.push(
      end === start
        ? `S${start.season}E${start.episode}`
        : `S${start.season}E${start.episode}-${end.episode}`,
    );
    i++;
  }
  return parts.join(' ');
}

/** Parses "S1E1-7 S2E3" (case-insensitive, spaces/commas/semicolons between parts). Invalid parts are skipped. */
export function parseEpisodes(text: string): EpisodeKey[] {
  const out: EpisodeKey[] = [];
  for (const part of text.split(/[\s,;]+/)) {
    const m = /^S(\d{1,3})E(\d{1,4})(?:-(\d{1,4}))?$/i.exec(part.trim());
    if (!m) continue;
    const season = Number(m[1]);
    const from = Number(m[2]);
    const to = m[3] ? Number(m[3]) : from;
    if (season < 1 || from < 1 || to < from || to - from > 2000) continue;
    for (let e = from; e <= to; e++) out.push({ season, episode: e });
  }
  return out;
}
