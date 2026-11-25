// Notification hooks: upcoming releases and notification settings.
import type { NotificationSettings, UpcomingResponse } from '@watchtracker/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { get, patch, post } from './client';
import { trackingKey } from './tracking';

export function useUpcoming() {
  return useQuery({
    // Under the tracking key, so any list change (also from another device) refreshes it.
    queryKey: [...trackingKey, 'upcoming'],
    queryFn: () => get<UpcomingResponse>('/api/tracking/upcoming'),
  });
}

export type PushSettingsResponse = NotificationSettings & { devices: number; pushAvailable: boolean };
export const pushSettingsKey = ['push-settings'] as const;

export function usePushSettings() {
  return useQuery({
    queryKey: pushSettingsKey,
    queryFn: () => get<PushSettingsResponse>('/api/push/settings'),
  });
}

export function useUpdatePushSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (s: Partial<NotificationSettings>) => patch<NotificationSettings>('/api/push/settings', s),
    onSettled: () => qc.invalidateQueries({ queryKey: pushSettingsKey }),
  });
}

export const useTestPush = () =>
  useMutation({ mutationFn: () => post<{ delivered: number }>('/api/push/test') });
