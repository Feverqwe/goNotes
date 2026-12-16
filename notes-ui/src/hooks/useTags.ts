import {useQuery} from '@tanstack/react-query';

import {api} from '../tools/api';
import {listOfflineTags} from '../tools/offlineNotes';

export const useTags = (offline = false) => {
  return useQuery({
    queryKey: [offline ? 'offline-tags' : 'tags'],
    queryFn: () => (offline ? listOfflineTags() : api.tags.list()),
    networkMode: offline ? 'always' : 'online',
    refetchInterval: offline ? false : 10000,
    refetchOnMount: offline ? 'always' : true,
    refetchOnWindowFocus: true,
  });
};
