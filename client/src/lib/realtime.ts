// One Socket.IO connection while logged in. A "change" message makes React Query
// re-fetch the affected data, so another device's tick appears here without reloading the page.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { forgetUser, meKey } from '../api/auth';
import { trackingKey } from '../api/tracking';
import { universesKey } from '../api/universes';

type ChangeMessage = { scope: 'tracking'; itemId?: number } | { scope: 'account' } | { scope: 'universes' };
const KEYS = { tracking: trackingKey, account: meKey, universes: universesKey } as const;
export type ConnectionState = 'connecting' | 'online' | 'reconnecting';

/** How long to collect change messages before refreshing. */
export const REFRESH_DELAY_MS = 250;

export function useRealtime(): ConnectionState {
  const qc = useQueryClient();
  const [state, setState] = useState<ConnectionState>('connecting');

  useEffect(() => {
    // Same origin as the page; the session cookie is sent automatically.
    const socket = io({ path: '/socket.io', transports: ['websocket', 'polling'] });
    let wasOnline = false;

    socket.on('connect', () => {
      // Back after a drop: changes may have been missed, so refresh everything.
      if (wasOnline) void qc.invalidateQueries();
      wasOnline = true;
      setState('online');
    });
    socket.on('disconnect', () => setState(wasOnline ? 'reconnecting' : 'connecting'));
    // Messages that arrive close together (e.g. a CSV import of 300 titles) cause one refresh, not 300.
    const pending = new Map<ChangeMessage['scope'], ReturnType<typeof setTimeout>>();
    socket.on('change', (m: ChangeMessage) => {
      if (pending.has(m.scope)) return;
      pending.set(
        m.scope,
        setTimeout(() => {
          pending.delete(m.scope);
          void qc.invalidateQueries({ queryKey: KEYS[m.scope] });
        }, REFRESH_DELAY_MS),
      );
    });
    // This session was ended elsewhere (logout, password change): back to the login page.
    socket.on('session-ended', () => forgetUser(qc));

    return () => {
      for (const timer of pending.values()) clearTimeout(timer);
      socket.close();
    };
  }, [qc]);

  return state;
}
