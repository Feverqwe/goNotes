import {useInfiniteQuery} from '@tanstack/react-query';

import {POST_LIMIT} from '../constants';
import {api} from '../tools/api';
import {type NoteFilters, type NotesPageCursor, listOfflineNotes} from '../tools/offlineNotes';

const initialPageParam: NotesPageCursor = {sortOrder: 0, isArchived: 0, id: 0};

export const useNotes = (filters: NoteFilters, offline: boolean) => {
  return useInfiniteQuery({
    queryKey: [offline ? 'offline-notes' : 'notes', filters],
    queryFn: async ({pageParam}) => {
      if (offline) return listOfflineNotes(filters, pageParam);

      return api.notes.list({
        id: filters.id,
        limit: POST_LIMIT,
        last_order: pageParam.sortOrder,
        last_archived: pageParam.isArchived,
        q: filters.q,
        tags: filters.tags.join(','),
        archived: filters.archived ? '1' : '0',
        deleted: filters.deleted ? '1' : '0',
      });
    },
    initialPageParam,
    getNextPageParam: (lastPage) => {
      if (lastPage.length < POST_LIMIT) return undefined;

      const lastNote = lastPage[lastPage.length - 1];
      return {sortOrder: lastNote.sort_order, isArchived: lastNote.is_archived, id: lastNote.id};
    },
    networkMode: offline ? 'always' : 'online',
    refetchInterval: offline ? false : 10000,
    refetchOnMount: offline ? 'always' : true,
    refetchOnWindowFocus: true,
  });
};
