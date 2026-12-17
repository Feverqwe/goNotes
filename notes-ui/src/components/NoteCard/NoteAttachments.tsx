import React, {FC, useCallback, useMemo, useRef, useSyncExternalStore} from 'react';

import {Stack} from '@mui/material';

import {Attachment} from '../../types';

import MediaPreview from './MediaPreview';
import MediaSpotlight from './MediaSpotlight';
import NoteAttachment from './NoteAttachment';

const stackSx = {mt: 1, pr: 0};
const galleryParam = 'gallery';
const galleryChangeEvent = 'gonotes:gallerychange';

function updateGalleryUrl(attachmentId: number | null, mode: 'push' | 'replace') {
  const url = new URL(window.location.href);

  if (attachmentId === null) {
    url.searchParams.delete(galleryParam);
  } else {
    url.searchParams.set(galleryParam, String(attachmentId));
  }

  if (mode === 'push') {
    window.history.pushState({...window.history.state, galleryOpened: true}, '', url);
  } else {
    window.history.replaceState(window.history.state, '', url);
  }
  window.dispatchEvent(new Event(galleryChangeEvent));
}

interface NoteAttachmentsProps {
  attachments: Attachment[];
}

const NoteAttachments: FC<NoteAttachmentsProps> = ({attachments}) => {
  const closingRef = useRef(false);
  const media = useMemo(
    () =>
      attachments.filter(
        (attachment) => attachment.file_type === 'image' || attachment.file_type === 'video',
      ),
    [attachments],
  );
  const otherAttachments = useMemo(
    () =>
      attachments.filter(
        (attachment) => attachment.file_type !== 'image' && attachment.file_type !== 'video',
      ),
    [attachments],
  );
  const subscribe = useCallback((onChange: () => void) => {
    const handlePopState = () => {
      closingRef.current = false;
      onChange();
    };
    window.addEventListener('popstate', handlePopState);
    window.addEventListener(galleryChangeEvent, onChange);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener(galleryChangeEvent, onChange);
    };
  }, []);
  const getCurrentIndex = useCallback(() => {
    if (media.length === 0) return -1;
    const attachmentId = new URLSearchParams(window.location.search).get(galleryParam);
    return media.findIndex((attachment) => String(attachment.id) === attachmentId);
  }, [media]);
  const currentIndex = useSyncExternalStore(subscribe, getCurrentIndex);
  const currentMedia = currentIndex === -1 ? null : (media[currentIndex] ?? null);

  const openSpotlight = useCallback((attachmentId: number) => {
    updateGalleryUrl(attachmentId, 'push');
  }, []);

  const closeSpotlight = useCallback(() => {
    if (closingRef.current) return;
    if (window.history.state?.galleryOpened) {
      closingRef.current = true;
      window.history.back();
    } else {
      updateGalleryUrl(null, 'replace');
    }
  }, []);

  const showPreviousMedia = useCallback(() => {
    if (currentIndex === -1 || media.length < 2) return;
    const previousIndex = (currentIndex - 1 + media.length) % media.length;
    updateGalleryUrl(media[previousIndex].id, 'replace');
  }, [currentIndex, media]);

  const showNextMedia = useCallback(() => {
    if (currentIndex === -1 || media.length < 2) return;
    const nextIndex = (currentIndex + 1) % media.length;
    updateGalleryUrl(media[nextIndex].id, 'replace');
  }, [currentIndex, media]);

  return (
    <>
      <Stack spacing={1} sx={stackSx}>
        {media.length > 0 && <MediaPreview media={media} onOpen={openSpotlight} />}
        {otherAttachments.map((attachment) => (
          <NoteAttachment key={attachment.id} att={attachment} />
        ))}
      </Stack>
      <MediaSpotlight
        media={currentMedia}
        currentIndex={currentIndex}
        mediaCount={media.length}
        onClose={closeSpotlight}
        onPrevious={showPreviousMedia}
        onNext={showNextMedia}
      />
    </>
  );
};

export default NoteAttachments;
