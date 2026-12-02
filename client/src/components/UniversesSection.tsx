// Profile → Universes: create universes, add shows and movies by searching, remove them, set a cover.
import { tmdbImage, universeNameSchema, type Universe } from '@watchtracker/shared';
import { useState } from 'react';
import { useSearch } from '../api/catalog';
import {
  useAddToUniverse,
  useCreateUniverse,
  useDeleteUniverse,
  useRemoveFromUniverse,
  useUniverseCover,
  useUniverses,
} from '../api/universes';
import { useDebounce } from '../lib/useDebounce';
import { useForm } from '../lib/useForm';
import { ConfirmDialog } from './ConfirmDialog';
import { Field, FormMessage } from './Field';
import { ImagePicker } from './ImagePicker';
import { useToast } from './Toast';

function AddTitle({ universe }: { universe: Universe }) {
  const [text, setText] = useState('');
  const query = useDebounce(text, 400);
  const search = useSearch(query);
  const add = useAddToUniverse();
  const toast = useToast();
  const inside = new Set(universe.items.map((i) => `${i.mediaType}:${i.tmdbId}`));

  return (
    <div className="universe-add">
      <label htmlFor={`add-${universe.id}`} className="visually-hidden">
        Add a show or movie to {universe.name}
      </label>
      <input
        id={`add-${universe.id}`}
        type="search"
        placeholder="Add a show or movie…"
        value={text}
        maxLength={100}
        onChange={(e) => setText(e.target.value)}
      />
      {query.trim() && search.data && (
        <ul className="universe-results">
          {search.data.results.slice(0, 6).map((r) => {
            const already = inside.has(`${r.mediaType}:${r.tmdbId}`);
            return (
              <li key={`${r.mediaType}-${r.tmdbId}`}>
                <button
                  disabled={already || add.isPending}
                  onClick={() =>
                    add.mutate(
                      { id: universe.id, tmdbId: r.tmdbId, mediaType: r.mediaType },
                      {
                        onSuccess: () => setText(''),
                        onError: (e) => toast({ message: e.message }),
                      },
                    )
                  }
                >
                  {r.title} {r.year ? `(${r.year})` : ''} · {r.mediaType === 'tv' ? 'Show' : 'Movie'}
                  {already ? ' ✓' : ''}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function UniverseCard({ universe }: { universe: Universe }) {
  const remove = useRemoveFromUniverse();
  const del = useDeleteUniverse();
  const cover = useUniverseCover();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const onError = (e: Error) => toast({ message: e.message });

  return (
    <div className="universe">
      <div className="universe-head">
        {universe.coverUrl && <img src={universe.coverUrl} alt="" className="thumb" />}
        <h3>{universe.name}</h3>
      </div>
      {universe.items.length === 0 ? (
        <p className="muted small">No titles yet.</p>
      ) : (
        <ul className="chips">
          {universe.items.map((i) => (
            <li key={i.id} className="chip">
              {i.posterPath && <img src={tmdbImage(i.posterPath, 'w92')!} alt="" />}
              <span>{i.title}</span>
              <button
                aria-label={`Remove ${i.title} from ${universe.name}`}
                onClick={() => remove.mutate({ id: universe.id, itemId: i.id }, { onError })}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      <AddTitle universe={universe} />
      <div className="universe-actions">
        <ImagePicker
          label={universe.coverUrl ? 'Change cover' : 'Add a cover'}
          busy={cover.isPending}
          onPick={(file) => cover.mutate({ id: universe.id, file }, { onError })}
        />
        <button className="link-danger" onClick={() => setConfirm(true)}>
          Delete universe
        </button>
      </div>
      {confirm && (
        <ConfirmDialog
          title={`Delete ${universe.name}?`}
          message="Only the group is deleted; the titles stay on your lists."
          confirmLabel="Delete"
          danger
          onConfirm={() => {
            setConfirm(false);
            del.mutate(universe.id, { onError });
          }}
          onCancel={() => setConfirm(false)}
        />
      )}
    </div>
  );
}

export function UniversesSection() {
  const universes = useUniverses();
  const create = useCreateUniverse();
  const form = useForm(universeNameSchema, { name: '' });
  const submit = form.onSubmit(async ({ name }) => {
    await create.mutateAsync(name);
    form.setValues({ name: '' });
  });

  return (
    <>
      <p className="muted small">
        Group related shows and movies, e.g. Breaking Bad, Better Call Saul and El Camino. Each title then
        links to the others on its page.
      </p>
      <form onSubmit={submit} noValidate className="universe-create">
        <Field label="New universe" placeholder="Name" {...form.field('name')} />
        <button className="btn btn-primary" disabled={create.isPending}>
          Create
        </button>
      </form>
      {form.formError && <FormMessage kind="error">{form.formError}</FormMessage>}
      {universes.isError && <FormMessage kind="error">{universes.error.message}</FormMessage>}
      {universes.data?.map((u) => (
        <UniverseCard key={u.id} universe={u} />
      ))}
    </>
  );
}
