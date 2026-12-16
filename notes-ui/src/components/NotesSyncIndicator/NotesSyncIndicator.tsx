import React from 'react';

import {CloudOffOutlined, ErrorOutlined} from '@mui/icons-material';
import {Box, CircularProgress, Tooltip} from '@mui/material';

const messages = {
  syncing: 'Сохраняем заметки для чтения офлайн…',
  opening: 'Открываем офлайн-копию…',
  offline: 'Офлайн · Только чтение',
  unavailable: 'Нет связи с сервером. Заметки ещё не сохранены для чтения офлайн.',
  error: 'Не удалось обновить офлайн-копию заметок',
};

const liveRegionSx = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  p: 0,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
};

const indicatorSx = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 36,
  height: 36,
  borderRadius: 1,
  cursor: 'help',
  '&:focus-visible': {
    outline: '2px solid',
    outlineColor: 'primary.main',
    outlineOffset: 2,
  },
};

export type NotesSyncStatus = keyof typeof messages;

interface NotesSyncIndicatorProps {
  status: NotesSyncStatus | null;
}

export default function NotesSyncIndicator({status}: NotesSyncIndicatorProps) {
  const message = status ? messages[status] : '';
  const pending = status === 'syncing' || status === 'opening';
  const warning = status === 'unavailable' || status === 'error';

  return (
    <>
      <Box component="span" role="status" sx={liveRegionSx}>
        {message}
      </Box>
      {status && (
        <Tooltip title={message} placement="top-end" arrow enterTouchDelay={0}>
          <Box
            component="span"
            role="img"
            aria-label={message}
            tabIndex={0}
            sx={{...indicatorSx, color: warning ? 'warning.main' : 'primary.main'}}
          >
            {pending ? (
              <CircularProgress size={20} color="inherit" aria-hidden />
            ) : warning ? (
              <ErrorOutlined fontSize="small" />
            ) : (
              <CloudOffOutlined fontSize="small" />
            )}
          </Box>
        </Tooltip>
      )}
    </>
  );
}
