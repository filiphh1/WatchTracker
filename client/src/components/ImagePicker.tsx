// A button that opens the file/photo picker and hands one checked image to `onPick`.
import { useRef } from 'react';
import { checkImageFile, IMAGE_TYPES } from '../api/media';
import { useToast } from './Toast';

export function ImagePicker({
  label,
  onPick,
  busy,
}: {
  label: string;
  onPick: (file: File) => void;
  busy?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();
  return (
    <>
      <button type="button" className="btn" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? 'Uploading…' : label}
      </button>
      <input
        ref={input}
        type="file"
        accept={IMAGE_TYPES.join(',')}
        hidden
        aria-label={label}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ''; // allow picking the same file again
          if (!file) return;
          const problem = checkImageFile(file);
          if (problem) toast({ message: problem });
          else onPick(file);
        }}
      />
    </>
  );
}
