// Image hooks: profile picture and custom covers.
import type { PublicUser, TrackedItem } from '@watchtracker/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { meKey } from './auth';
import { del, uploadImage } from './client';
import { trackingKey } from './tracking';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Quick check in the browser for instant feedback; the server checks the real file content again. */
export function checkImageFile(file: File): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return 'Please choose a JPEG, PNG or WebP image.';
  if (file.size > MAX_IMAGE_BYTES) return 'The image is larger than 5 MB.';
  return null;
}

export function useAvatar() {
  const qc = useQueryClient();
  const onSuccess = ({ user }: { user: PublicUser }) => qc.setQueryData(meKey, user);
  return {
    upload: useMutation({
      mutationFn: (file: File) => uploadImage<{ user: PublicUser }>('/api/account/avatar', file),
      onSuccess,
    }),
    remove: useMutation({ mutationFn: () => del<{ user: PublicUser }>('/api/account/avatar'), onSuccess }),
  };
}

export function useCover(itemId: number) {
  const qc = useQueryClient();
  const onSettled = () => qc.invalidateQueries({ queryKey: trackingKey });
  return {
    upload: useMutation({
      mutationFn: (file: File) => uploadImage<TrackedItem>(`/api/tracking/${itemId}/cover`, file),
      onSettled,
    }),
    remove: useMutation({ mutationFn: () => del<TrackedItem>(`/api/tracking/${itemId}/cover`), onSettled }),
  };
}
