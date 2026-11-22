// Replace a tracked title's poster with your own image (or go back to the TMDB poster).
import type { TrackedItem } from '@watchtracker/shared';
import { useCover } from '../api/media';
import { ImagePicker } from './ImagePicker';
import { useToast } from './Toast';

export function CoverControls({ item }: { item: TrackedItem }) {
  const { upload, remove } = useCover(item.id);
  const toast = useToast();
  const onError = (e: Error) => toast({ message: e.message });
  return (
    <div className="cover-controls">
      <ImagePicker
        label={item.customCoverUrl ? 'Change my cover' : 'Use my own cover'}
        busy={upload.isPending}
        onPick={(file) => upload.mutate(file, { onError })}
      />
      {item.customCoverUrl && (
        <button
          className="link-danger"
          disabled={remove.isPending}
          onClick={() => remove.mutate(undefined, { onError })}
        >
          Use the original poster
        </button>
      )}
    </div>
  );
}
