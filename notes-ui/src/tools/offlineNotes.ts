import Dexie, {type EntityTable} from 'dexie';

import {POST_LIMIT} from '../constants';
import type {Note} from '../types';

import {api} from './api';
import type {NoteSyncVersion, SyncedNote} from './types';

const db = new Dexie('goNotes-offline-notes') as Dexie & {
  notes: EntityTable<SyncedNote, 'id'>;
  sync: EntityTable<{id: string; generation: number}, 'id'>;
};

db.version(1).stores({notes: 'id, sort_order, [id+etag]', sync: 'id'});

export const readOfflineSyncState = () => db.sync.get('notes');

async function readOfflineNoteVersions() {
  const versions: NoteSyncVersion[] = [];
  await db.notes.orderBy('[id+etag]').eachKey((key) => {
    const [id, etag] = key as [number, string];
    versions.push({id, etag});
  });
  return versions;
}

export async function syncOfflineNotes(signal: AbortSignal) {
  while (true) {
    const [state, notes] = await db.transaction('r', db.notes, db.sync, () =>
      Promise.all([readOfflineSyncState(), readOfflineNoteVersions()]),
    );
    const changes = await api.notes.sync({notes}, {signal, timeout: 8000});
    signal.throwIfAborted();

    if (state && !changes.notes.length && !changes.deleted_ids.length) return;

    // Apply the changes only if the local inventory used for the request is current.
    const applied = await db.transaction('rw', db.notes, db.sync, async () => {
      if ((await readOfflineSyncState())?.generation !== state?.generation) return false;
      signal.throwIfAborted();

      if (changes.notes.length) await db.notes.bulkPut(changes.notes);
      if (changes.deleted_ids.length) await db.notes.bulkDelete(changes.deleted_ids);
      await db.sync.put({
        id: 'notes',
        generation: (state?.generation ?? 0) + 1,
      });
      return true;
    });

    if (applied) return;
    signal.throwIfAborted();
  }
}

export interface NoteFilters {
  id?: number;
  q: string;
  tags: string[];
  archived: boolean;
  deleted: boolean;
}

export interface NotesPageCursor {
  sortOrder: number;
  isArchived: number;
  id: number;
}

function matchWord(word: string) {
  if (!word.includes('%') && !word.includes('_')) {
    return (text: string) => text.includes(word);
  }

  // SQLite LIKE uses % for gaps and _ for one character. Match each segment
  // separately so multiple gaps never cause regex backtracking.
  const segments = word
    .split('%')
    .filter(Boolean)
    .map(
      (part) =>
        new RegExp(
          Array.from(part, (char) =>
            char === '_' ? '.' : char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
          ).join(''),
          'gsu',
        ),
    );

  return (text: string) => {
    let next = 0;
    return segments.every((segment) => {
      segment.lastIndex = next;
      if (!segment.test(text)) return false;
      next = segment.lastIndex;
      return true;
    });
  };
}

export async function listOfflineNotes(
  filters: NoteFilters,
  cursor: NotesPageCursor,
): Promise<Note[]> {
  const id = filters.id && filters.id > 0 ? filters.id : undefined;
  const words = id ? [] : filters.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matchers = words.map(matchWord);
  const tags = id ? [] : filters.tags.map((tag) => tag.trim().toLowerCase());
  const groupByArchived = tags.length > 0 && !filters.deleted;

  const readGroup = (archived: number | undefined, limit: number) => {
    const sameGroup = !groupByArchived || archived === cursor.isArchived;
    const records =
      cursor.id && sameGroup
        ? db.notes.where('sort_order').belowOrEqual(cursor.sortOrder)
        : db.notes.orderBy('sort_order');
    return records
      .reverse()
      .filter((note) => {
        if (
          cursor.id &&
          sameGroup &&
          note.sort_order === cursor.sortOrder &&
          note.id >= cursor.id
        ) {
          return false;
        }
        const matchesFilters =
          Boolean(note.is_deleted) === filters.deleted &&
          (archived === undefined || note.is_archived === archived) &&
          (!id || note.id === id) &&
          tags.every((tag) => note.tags?.includes(tag));
        if (!matchesFilters || matchers.length === 0) return matchesFilters;

        const text = note.content.toLowerCase();
        return matchers.every((match) => match(text));
      })
      .limit(limit)
      .toArray();
  };

  if (groupByArchived) {
    if (cursor.isArchived) return readGroup(1, POST_LIMIT);
    const active = await readGroup(0, POST_LIMIT);
    if (active.length === POST_LIMIT) return active;
    return active.concat(await readGroup(1, POST_LIMIT - active.length));
  }

  const archived = filters.deleted || id || words.length ? undefined : Number(filters.archived);
  return readGroup(archived, POST_LIMIT);
}

export async function listOfflineTags() {
  const tags = new Set<string>();
  await db.notes.each((note) => note.tags?.forEach((tag) => tags.add(tag)));
  return Array.from(tags).sort();
}
