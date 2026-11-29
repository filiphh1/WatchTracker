// Import / export the library as CSV.
//
// Export columns: title,type,status,tmdb_id,episodes   (episodes = ticks of a show, e.g. "S1E1-7 S2E1-3")
// Import: a header row is required; recognised columns (any order, any letter case): title, type, status,
// year, tmdb_id, episodes. `type` and `status` values are case-insensitive.
import type { MediaType, TrackStatus } from '@watchtracker/shared';
import { formatEpisodes, parseCsv, parseEpisodes, toCsv } from '../domain/csv.js';
import { badRequest, HttpError } from '../http/errors.js';
import { logger } from '../logger.js';
import type { TrackingRepository } from '../repositories/tracking-repository.js';
import type { CatalogService } from './catalog-service.js';
import type { ShowProgressService } from './show-progress-service.js';
import type { TrackingService } from './tracking-service.js';

export const MAX_IMPORT_ROWS = 2000;

export interface ImportResult {
  imported: number;
  duplicates: number;
  notFound: { line: number; title: string }[];
  errors: { line: number; message: string }[];
}

const TYPES: Record<string, MediaType> = {
  movie: 'movie',
  film: 'movie',
  movies: 'movie',
  tv: 'tv',
  show: 'tv',
  shows: 'tv',
  series: 'tv',
  'tv show': 'tv',
};
const STATUSES: Record<string, TrackStatus> = {
  watched: 'watched',
  seen: 'watched',
  done: 'watched',
  watchlist: 'watchlist',
  'watch list': 'watchlist',
  'to watch': 'watchlist',
  '': 'watchlist',
};

interface Row {
  line: number;
  title: string;
  type: MediaType;
  status: TrackStatus;
  year: number | null;
  tmdbId: number | null;
  episodes: string;
}

export class LibraryService {
  constructor(
    private readonly items: TrackingRepository,
    private readonly tracking: TrackingService,
    private readonly progress: ShowProgressService,
    private readonly catalog: CatalogService,
  ) {}

  exportCsv(userId: number): string {
    const rows = this.items
      .list(userId)
      .map((r) => [
        r.title,
        r.media_type,
        r.status,
        r.tmdb_id,
        r.media_type === 'tv' ? formatEpisodes(this.items.watchedEpisodes(r.id)) : '',
      ]);
    return toCsv(['title', 'type', 'status', 'tmdb_id', 'episodes'], rows);
  }

  async importCsv(userId: number, text: string): Promise<ImportResult> {
    const rows = this.parse(text);
    const result: ImportResult = { imported: 0, duplicates: 0, notFound: [], errors: [] };
    // A few rows at a time; the TMDB adapter's own limit and cache keep this gentle on TMDB and the Pi.
    const queue = [...rows.valid];
    result.errors.push(...rows.errors);
    const worker = async () => {
      for (let row = queue.shift(); row; row = queue.shift()) await this.importRow(userId, row, result);
    };
    await Promise.all(Array.from({ length: 4 }, worker));
    result.notFound.sort((a, b) => a.line - b.line);
    result.errors.sort((a, b) => a.line - b.line);
    return result;
  }

  private parse(text: string): { valid: Row[]; errors: ImportResult['errors'] } {
    const table = parseCsv(text);
    if (table.length === 0) throw badRequest('The file is empty');
    const header = table[0]!.map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
    const col = (name: string) => header.indexOf(name);
    if (col('type') < 0 || (col('title') < 0 && col('tmdb_id') < 0))
      throw badRequest('The first line must be a header with at least the columns "title" and "type"');
    if (table.length - 1 > MAX_IMPORT_ROWS)
      throw new HttpError(413, `At most ${MAX_IMPORT_ROWS} titles per import`, 'TOO_LARGE');

    const valid: Row[] = [];
    const errors: ImportResult['errors'] = [];
    table.slice(1).forEach((cells, i) => {
      const line = i + 2; // line 1 is the header
      const get = (name: string) => (col(name) >= 0 ? (cells[col(name)] ?? '').trim() : '');
      const type = TYPES[get('type').toLowerCase()];
      const status = STATUSES[get('status').toLowerCase()];
      const title = get('title').slice(0, 200);
      const tmdbId = /^\d{1,9}$/.test(get('tmdb_id')) ? Number(get('tmdb_id')) : null;
      const year = /^\d{4}$/.test(get('year')) ? Number(get('year')) : null;
      if (!type) errors.push({ line, message: `Unknown type "${get('type')}" (use movie or tv)` });
      else if (!status)
        errors.push({ line, message: `Unknown status "${get('status')}" (use watched or watchlist)` });
      else if (!title && !tmdbId) errors.push({ line, message: 'Missing title' });
      else valid.push({ line, title, type, status, year, tmdbId, episodes: get('episodes') });
    });
    return { valid, errors };
  }

  private async importRow(userId: number, row: Row, result: ImportResult): Promise<void> {
    try {
      const tmdbId = row.tmdbId ?? (await this.find(row));
      if (!tmdbId) {
        result.notFound.push({ line: row.line, title: row.title });
        return;
      }
      if (this.items.findByTmdb(userId, row.type, tmdbId)) {
        result.duplicates++;
        return;
      }
      const item = await this.tracking.add(
        userId,
        row.type,
        tmdbId,
        row.type === 'movie' ? row.status : undefined,
      );
      if (row.type === 'tv') {
        const listed = parseEpisodes(row.episodes);
        if (listed.length > 0) await this.progress.importTicks(userId, item.id, listed);
        else if (row.status === 'watched')
          await this.progress.markWatched(userId, item.id).catch(() => undefined);
      }
      result.imported++;
    } catch (err) {
      if (err instanceof HttpError && err.status === 404) {
        result.notFound.push({ line: row.line, title: row.title || `TMDB id ${row.tmdbId}` });
      } else if (err instanceof HttpError && err.status === 409) {
        result.duplicates++;
      } else {
        logger.warn(`Import line ${row.line} failed: ${(err as Error).message}`);
        result.errors.push({ line: row.line, message: (err as Error).message });
      }
    }
  }

  /** First search result of the right type; with a year, the result from that year is preferred. */
  private async find(row: Row): Promise<number | null> {
    const res = await this.catalog.search(row.title);
    const sameType = res.results.filter((r) => r.mediaType === row.type);
    const pick = (row.year && sameType.find((r) => r.year === row.year)) || sameType[0];
    return pick?.tmdbId ?? null;
  }
}
