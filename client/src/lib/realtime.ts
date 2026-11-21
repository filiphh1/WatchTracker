// One Socket.IO connection while logged in. A "change" message makes React Query
// re-fetch the affected data, so another device's tick appears here without reloading the page.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { forgetUser, meKey } from '../api/auth';
import { trackingKey } from '../api/tracking';

type ChangeMessage = { scope: 'tracking'; itemId?: number } | { scope: 'account' };
export type ConnectionState = 'connecting' | 'online' | 'reconnecting';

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
    socket.on('change', (m: ChangeMessage) => {
      void qc.invalidateQueries({ queryKey: m.scope === 'tracking' ? trackingKey : meKey });
    });
    // This session was ended elsewhere (logout, password change): back to the login page.
    socket.on('session-ended', () => forgetUser(qc));

    return () => {
      socket.close();
    };
  }, [qc]);

  return state;
}
