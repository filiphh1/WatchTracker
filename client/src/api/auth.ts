// React Query hooks for the logged-in user. The server is the source of truth: the ['me'] query
// holds the current user (or null), and login/logout simply update or clear it.
import type { LoginInput, PublicUser, RegisterInput } from '@watchtracker/shared';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { forgetLists, restoreLists } from '../lib/device-cache';
import { ApiRequestError, get, patch, post } from './client';

export const meKey = ['me'] as const;

export function useMe() {
  const qc = useQueryClient();
  return useQuery({
    queryKey: meKey,
    queryFn: async () => {
      try {
        const { user } = await get<{ user: PublicUser }>('/api/auth/me');
        // Before any page renders: this device's last copy of the lists, so they show at once.
        restoreLists(qc, user.id);
        return user;
      } catch (e) {
        if (e instanceof ApiRequestError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Logged out (here or elsewhere): mark "no user" first, so the route guards send the page to /login,
 * then drop every other cached answer of the previous user.
 */
export function forgetUser(qc: QueryClient) {
  qc.setQueryData(meKey, null);
  qc.removeQueries({ predicate: (q) => q.queryKey[0] !== meKey[0] });
  forgetLists();
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => post<{ user: PublicUser }>('/api/auth/login', input),
    onSuccess: ({ user }) => {
      restoreLists(qc, user.id);
      qc.setQueryData(meKey, user);
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => post('/api/auth/logout'),
    onSettled: () => forgetUser(qc),
  });
}

export const useRegister = () =>
  useMutation({
    mutationFn: (input: RegisterInput) => post<{ user: PublicUser }>('/api/auth/register', input),
  });

export const useResendVerification = () =>
  useMutation({ mutationFn: (login: string) => post('/api/auth/resend-verification', { login }) });

export const useForgotPassword = () =>
  useMutation({ mutationFn: (email: string) => post('/api/auth/forgot-password', { email }) });

export const useResetPassword = () =>
  useMutation({
    mutationFn: (input: { token: string; password: string }) => post('/api/auth/reset-password', input),
  });

export function useVerifyEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (token: string) => post<{ user: PublicUser }>('/api/auth/verify-email', { token }),
    // If this browser is logged in as that user, show the verified state right away.
    onSuccess: () => qc.invalidateQueries({ queryKey: meKey }),
  });
}

/** PATCH /api/account/{field}; on success the returned user replaces the cached one. */
export function useUpdateAccount<B>(field: 'username' | 'email' | 'password') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: B) => patch<{ user?: PublicUser } | undefined>(`/api/account/${field}`, body),
    onSuccess: (data) => {
      if (data?.user) qc.setQueryData(meKey, data.user);
    },
  });
}
