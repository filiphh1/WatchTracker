// Profile → Import / Export: download the library as CSV, or import a CSV file.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Upload } from 'lucide-react';
import { useRef } from 'react';
import { ApiRequestError } from '../api/client';
import { trackingKey } from '../api/tracking';
import { FormMessage } from './Field';

interface ImportResult {
  imported: number;
  duplicates: number;
  notFound: { line: number; title: string }[];
  errors: { line: number; message: string }[];
}

async function uploadCsv(file: File): Promise<ImportResult> {
  const res = await fetch('/api/tracking/import', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'text/csv' },
    body: await file.text(),
  });
  const body = (await res.json().catch(() => ({}))) as ImportResult & { error?: string };
  if (!res.ok) throw new ApiRequestError(res.status, body.error ?? 'Import failed');
  return body;
}

export function ImportExportSection() {
  const input = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const importFile = useMutation({
    mutationFn: uploadCsv,
    onSettled: () => qc.invalidateQueries({ queryKey: trackingKey }),
  });
  const r = importFile.data;

  return (
    <>
      <p className="muted small">
        CSV with a header line. Columns: <code>title</code>, <code>type</code> (movie / tv),{' '}
        <code>status</code> (watched / watchlist), optional <code>year</code>, <code>tmdb_id</code> and{' '}
        <code>episodes</code> (e.g. “S1E1-7 S2E1”). The export contains everything, including episode
        progress, and can be imported again.
      </p>
      <a className="btn" href="/api/tracking/export" download>
        <Download size={16} aria-hidden="true" /> Export my library (CSV)
      </a>
      <button className="btn" disabled={importFile.isPending} onClick={() => input.current?.click()}>
        <Upload size={16} aria-hidden="true" />
        {importFile.isPending ? 'Importing… (this can take a minute)' : 'Import a CSV file'}
      </button>
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv"
        hidden
        aria-label="Import a CSV file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) importFile.mutate(file);
        }}
      />
      {importFile.isError && <FormMessage kind="error">{importFile.error.message}</FormMessage>}
      {r && (
        <div className="import-result" role="status">
          <p>
            <b>{r.imported}</b> imported · <b>{r.duplicates}</b> already on your lists
            {r.notFound.length > 0 && (
              <>
                {' '}
                · <b>{r.notFound.length}</b> not found
              </>
            )}
            {r.errors.length > 0 && (
              <>
                {' '}
                · <b>{r.errors.length}</b> with errors
              </>
            )}
          </p>
          {r.notFound.length > 0 && (
            <details>
              <summary>Not found (add the year, or the TMDB id)</summary>
              <ul>
                {r.notFound.map((n) => (
                  <li key={n.line}>
                    Line {n.line}: {n.title}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {r.errors.length > 0 && (
            <details>
              <summary>Errors</summary>
              <ul>
                {r.errors.map((e) => (
                  <li key={e.line}>
                    Line {e.line}: {e.message}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </>
  );
}
