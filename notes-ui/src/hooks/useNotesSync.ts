import {useEffect, useSyncExternalStore} from 'react';

import {useQuery, useQueryClient} from '@tanstack/react-query';
import {isAxiosError} from 'axios';

import type {NotesSyncStatus} from '../components/NotesSyncIndicator/NotesSyncIndicator';
import {readOfflineSyncState, syncOfflineNotes} from '../tools/offlineNotes';

function subscribeToConnection(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

const isBrowserOnline = () => navigator.onLine;
const syncKey = ['offline-notes-sync'];
const copyKey = ['offline-notes-state'];

export function useNotesSync() {
  const queryClient = useQueryClient();
  const online = useSyncExternalStore(subscribeToConnection, isBrowserOnline);
  const sync = useQuery({
    queryKey: syncKey,
    queryFn: async ({signal}) => {
      try {
        await syncOfflineNotes(signal);
        return true;
      } finally {
        queryClient.invalidateQueries({queryKey: copyKey});
      }
    },
    enabled: online,
    staleTime: 0,
    networkMode: 'always',
    refetchInterval: 10000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const offline =
    !online ||
    (isAxiosError(sync.error) &&
      (!sync.error.response || [502, 503, 504].includes(sync.error.response.status)));

  const local = useQuery({
    queryKey: [...copyKey, offline],
    queryFn: async () => (await readOfflineSyncState()) ?? null,
    staleTime: Infinity,
    networkMode: 'always',
    retry: false,
  });

  useEffect(() => {
    return queryClient.getMutationCache().subscribe((event) => {
      if (online && event.type === 'updated' && event.action.type === 'success') {
        queryClient.invalidateQueries({queryKey: syncKey});
      }
    });
  }, [online, queryClient]);

  let status: NotesSyncStatus | null = null;
  if (offline) {
    if (local.isPending) status = 'opening';
    else status = local.data ? 'offline' : 'unavailable';
  } else if (sync.isError || local.isError) {
    status = 'error';
  } else if (!local.isPending && !local.data) {
    status = 'syncing';
  }
  return {offline, status};
}
