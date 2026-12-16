import React, {FC, memo, useCallback, useMemo, useRef, useState} from 'react';

import {DragEndEvent} from '@dnd-kit/core';
import {arrayMove} from '@dnd-kit/sortable';
import {useMutation, useQueryClient} from '@tanstack/react-query';

import {useNotesReadOnly} from '../../ctx/NotesReadOnlyCtx';
import {useTags} from '../../hooks/useTags';
import {api} from '../../tools/api';
import {ReorderTagsRequest} from '../../tools/types';
import TagsNavigationList from '../TagsNavigationList/TagsNavigationList';

interface TagsNavigationProps {
  currentTags: string[];
  showArchived: boolean;
  showTrash: boolean;
  isGlobalSearch: boolean;
  hasSelectedNote: boolean;
  onResetFilters: () => void;
  onTagClick: (tag: string) => void;
  onActionFinished: () => void;
}

const TagsNavigation: FC<TagsNavigationProps> = ({
  currentTags,
  showArchived,
  showTrash,
  isGlobalSearch,
  hasSelectedNote,
  onResetFilters,
  onTagClick,
  onActionFinished,
}: TagsNavigationProps) => {
  const queryClient = useQueryClient();
  const offline = useNotesReadOnly();

  const [isReorderMode, setIsReorderMode] = useState(false);
  const [orderedTags, setOrderedTags] = useState<string[]>([]);
  const [tagFilter, setTagFilter] = useState('');
  const orderedTagsRef = useRef(orderedTags);
  orderedTagsRef.current = orderedTags;

  const {data: allTags = []} = useTags(offline);

  const resetFiltersAndClose = useCallback(() => {
    onResetFilters();
    onActionFinished();
  }, [onActionFinished, onResetFilters]);

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const {active, over} = event;
    if (over && active.id !== over.id) {
      setOrderedTags((items) => {
        const oldIndex = items.indexOf(active.id as string);
        const newIndex = items.indexOf(over.id as string);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  }, []);

  const moveTag = useCallback((tag: string, direction: 'up' | 'down') => {
    setOrderedTags((prev) => {
      const idx = prev.indexOf(tag);
      if (idx === -1) return prev;
      const newIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (newIdx < 0 || newIdx >= prev.length) return prev;
      const newArray = [...prev];
      const [movedItem] = newArray.splice(idx, 1);
      newArray.splice(newIdx, 0, movedItem);
      return newArray;
    });
  }, []);

  const reorderMutation = useMutation({
    mutationFn: (params: ReorderTagsRequest) => api.tags.reorder(params),
    onSuccess: async () => {
      await queryClient.invalidateQueries({queryKey: ['tags']});
      setIsReorderMode(false);
      setOrderedTags([]);
    },
  });

  const toggleReorderMode = useCallback(() => {
    if (isReorderMode) {
      reorderMutation.mutate({names: orderedTagsRef.current});
    } else {
      setIsReorderMode(true);
      setOrderedTags(allTags);
    }
  }, [allTags, isReorderMode, reorderMutation]);

  const handleNavigateToTag = useCallback(
    (tag: string) => {
      onTagClick(tag);
      onActionFinished();
    },
    [onActionFinished, onTagClick],
  );

  const clearTagFilter = useCallback(() => setTagFilter(''), []);

  const visibleTags = useMemo(() => {
    if (isReorderMode && !offline) return orderedTags;

    const normalizedFilter = tagFilter.trim().replace(/^#/, '').toLocaleLowerCase();
    if (!normalizedFilter) return allTags;

    return allTags.filter((tag) => tag.toLocaleLowerCase().includes(normalizedFilter));
  }, [allTags, isReorderMode, offline, orderedTags, tagFilter]);

  return (
    <TagsNavigationList
      tags={visibleTags}
      totalTagCount={allTags.length}
      tagFilter={tagFilter}
      currentTags={currentTags}
      showArchived={showArchived}
      showTrash={showTrash}
      isGlobalSearch={isGlobalSearch}
      hasSelectedNote={hasSelectedNote}
      isReorderMode={isReorderMode && !offline}
      onResetFilters={resetFiltersAndClose}
      onToggleReorder={toggleReorderMode}
      onDragEnd={handleDragEnd}
      onMove={moveTag}
      onTagClick={handleNavigateToTag}
      onTagFilterChange={setTagFilter}
      onTagFilterClear={clearTagFilter}
    />
  );
};
export default memo(TagsNavigation);
