import React, {useState} from 'react';

import type {Meta, StoryObj} from '@storybook/react-vite';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import type {AxiosAdapter} from 'axios';

import {NotesReadOnlyContext} from '../../ctx/NotesReadOnlyCtx';
import {apiClient} from '../../tools/api';
import type {Note} from '../../types';
import type {NotesView} from '../../utils/noteFilters';
import NavigationDrawer from '../NavigationDrawer/NavigationDrawer';
import NoteEditor from '../NoteEditor/NoteEditor';
import NoteMenu from '../NoteMenu/NoteMenu';
import NotesFeed from '../NotesFeed/NotesFeed';
import NotesHeader from '../NotesHeader/NotesHeader';
import TagsNavigationList from '../TagsNavigationList/TagsNavigationList';

import NotesScreen from './NotesScreen';

const queryClient = new QueryClient();
const noop = () => undefined;

const noteDefaults = {
  created_at: '2026-12-15T10:30:00Z',
  updated_at: '2026-12-15T10:30:00Z',
  is_archived: 0,
  is_deleted: 0,
};

const exampleNotes: Note[] = [
  {
    ...noteDefaults,
    id: 5,
    sort_order: 5,
    content:
      '## Поездка в выходные\n\n- Проверить прогноз\n- Скачать карту\n- Зарядить пауэрбанк\n\n#путешествия',
    tags: ['путешествия'],
  },
  {
    ...noteDefaults,
    id: 4,
    sort_order: 4,
    content:
      '## Заметки со встречи\n\nПодготовить черновик к четвергу. На следующей встрече обсудить сроки и распределить задачи.\n\n#работа',
    tags: ['работа'],
  },
  {
    ...noteDefaults,
    id: 3,
    sort_order: 3,
    content: '## Идеи на январь\n\nСобрать список книг, к которым хочется вернуться.\n\n#идеи',
    tags: ['идеи'],
  },
  {
    ...noteDefaults,
    id: 2,
    sort_order: 2,
    is_archived: 1,
    content: 'Маршрут на осень\n\n#путешествия',
    tags: ['путешествия'],
  },
  {
    ...noteDefaults,
    id: 1,
    sort_order: 1,
    is_deleted: 1,
    content: 'Старый список задач',
    tags: [],
  },
];

const demoTags = Array.from(new Set(exampleNotes.flatMap((note) => note.tags ?? []))).sort();

const mockAPI: AxiosAdapter = async (config) => {
  let result: unknown = 'ok';
  switch (config.url) {
    case '/api/tags/list':
      result = demoTags;
      break;
    case '/api/messages/list':
      result = exampleNotes.filter((note) => !config.params?.id || note.id === config.params.id);
      break;
    case '/api/messages/send':
      result = {id: 6};
      break;
  }
  return {config, data: {result}, headers: {}, status: 200, statusText: 'OK'};
};

interface ScreenPreviewProps {
  status: 'offline' | 'syncing' | null;
}

function ScreenPreview({status}: ScreenPreviewProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [view, setView] = useState<NotesView>('notes');
  const [tag, setTag] = useState('');
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [menu, setMenu] = useState<{anchor: Element; note: Note} | null>(null);

  const showArchive = view === 'archive';
  const showTrash = view === 'trash';
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const hasActiveFilters = view !== 'notes' || words.length > 0;
  const pageTitle = showTrash
    ? 'Корзина'
    : words.length > 0
      ? 'Поиск'
      : showArchive
        ? 'Архив'
        : tag || 'Заметки';

  const notes = exampleNotes.filter((note) => {
    if (Boolean(note.is_deleted) !== showTrash) return false;
    if (tag && !note.tags?.includes(tag)) return false;
    if (words.length === 0 && !showTrash && !tag && Boolean(note.is_archived) !== showArchive) {
      return false;
    }
    const content = note.content.toLowerCase();
    return words.every((word) => content.includes(word));
  });

  function navigate(next: NotesView, nextTag = '') {
    setView(next);
    setTag(nextTag);
    setQuery('');
    setDrawerOpen(false);
  }

  function search(value: string) {
    if (!showTrash) {
      setView('notes');
      setTag('');
    }
    setQuery(value);
  }

  function openTag(value: string) {
    navigate('tag', value);
  }

  function openEditor(note: Note | null) {
    setMenu(null);
    setDrawerOpen(false);
    setEditingNote(note);
    setEditorOpen(true);
  }

  function closeEditor() {
    setEditorOpen(false);
    setEditingNote(null);
  }

  return (
    <NotesReadOnlyContext.Provider value={status === 'offline'}>
      <NotesScreen
        syncStatus={status}
        header={
          <NotesHeader
            searchQuery={query}
            onSearchQueryChange={search}
            showArchived={showArchive}
            showTrash={showTrash}
            hasActiveFilters={hasActiveFilters}
            pageTitle={pageTitle}
            onResetFilters={() => navigate('notes')}
            onMenuClick={() => setDrawerOpen((open) => !open)}
          />
        }
        navigation={
          <NavigationDrawer
            open={drawerOpen}
            onOpen={() => setDrawerOpen(true)}
            onClose={() => setDrawerOpen(false)}
            onCreateClick={() => openEditor(null)}
            showArchived={showArchive}
            onArchiveClick={() => navigate('archive')}
            showTrash={showTrash}
            onTrashClick={() => navigate('trash')}
          >
            <TagsNavigationList
              tags={demoTags.filter((name) => name.includes(tagFilter.toLowerCase().trim()))}
              totalTagCount={demoTags.length}
              tagFilter={tagFilter}
              currentTags={tag ? [tag] : []}
              showArchived={showArchive}
              showTrash={showTrash}
              isGlobalSearch={!showTrash && words.length > 0}
              hasSelectedNote={false}
              isReorderMode={false}
              onResetFilters={() => navigate('notes')}
              onToggleReorder={noop}
              onDragEnd={noop}
              onMove={noop}
              onTagClick={openTag}
              onTagFilterChange={setTagFilter}
              onTagFilterClear={() => setTagFilter('')}
            />
          </NavigationDrawer>
        }
        footer={
          <>
            <NoteEditor
              syncStatus={status}
              open={editorOpen}
              setOpen={setEditorOpen}
              onClose={closeEditor}
              editingNote={editingNote}
              currentTags={tag ? [tag] : []}
            />
            {menu && (
              <NoteMenu
                anchorElement={menu.anchor}
                note={menu.note}
                onClose={() => setMenu(null)}
                onEdit={() => openEditor(menu.note)}
                onEnterSelectionMode={() => setMenu(null)}
                onEnterReorderMode={() => setMenu(null)}
                onDelete={() => setMenu(null)}
                onToggleArchive={() => setMenu(null)}
                onRestore={() => setMenu(null)}
                showTrash={showTrash}
              />
            )}
          </>
        }
      >
        <NotesFeed
          notes={notes}
          isLoading={false}
          isError={false}
          error={null}
          hasActiveFilters={hasActiveFilters}
          hasNextPage={false}
          loadMoreRef={noop}
          onDragEnd={noop}
          onTagClick={([name]) => openTag(name)}
          onOpenMenu={(event, note) => setMenu({anchor: event.currentTarget, note})}
          isSelectMode={false}
          selectedIds={[]}
          onToggleSelection={noop}
          onEdit={openEditor}
          isReorderMode={false}
          onMove={noop}
          onRequestDelete={noop}
        />
      </NotesScreen>
    </NotesReadOnlyContext.Provider>
  );
}

const meta = {
  title: 'Screens/Notes',
  component: ScreenPreview,
  parameters: {layout: 'fullscreen', contentWidth: '100%'},
  decorators: [
    (Story) => (
      <QueryClientProvider client={queryClient}>
        <Story />
      </QueryClientProvider>
    ),
  ],
  beforeEach() {
    const originalAdapter = apiClient.defaults.adapter;
    apiClient.defaults.adapter = mockAPI;
    return () => {
      apiClient.defaults.adapter = originalAdapter;
    };
  },
  args: {status: 'offline'},
} satisfies Meta<typeof ScreenPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Offline: Story = {};
export const Online: Story = {args: {status: null}};
export const InitialSync: Story = {args: {status: 'syncing'}};
