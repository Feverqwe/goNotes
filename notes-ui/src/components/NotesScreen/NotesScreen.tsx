import React, {type PropsWithChildren, type ReactNode} from 'react';

import {Box, Container} from '@mui/material';

import {DESKTOP_NOTE_CARD_WIDTH} from '../../constants';
import NotesSyncIndicator, {type NotesSyncStatus} from '../NotesSyncIndicator/NotesSyncIndicator';

const floatingIndicatorSx = {
  display: {xs: 'none', md: 'block'},
  position: 'fixed',
  right: '2px',
  zIndex: 'appBar',
};

const wrapperSx = {minHeight: '100vh', display: 'flex', flexDirection: 'column'};
const feedSx = {
  flexGrow: 1,
  maxWidth: {md: DESKTOP_NOTE_CARD_WIDTH},
  px: {md: 0},
  pt: 1,
  pb: {xs: 7.5, md: 1},
};

interface NotesScreenProps extends PropsWithChildren {
  header: ReactNode;
  navigation: ReactNode;
  syncStatus: NotesSyncStatus | null;
  footer?: ReactNode;
  hasActionBar?: boolean;
}

export default function NotesScreen({
  header,
  navigation,
  syncStatus,
  footer,
  hasActionBar = false,
  children,
}: NotesScreenProps) {
  return (
    <Box sx={wrapperSx}>
      {header}
      <Box sx={{display: 'flex'}}>
        {navigation}
        <Container maxWidth="sm" sx={[feedSx, Boolean(syncStatus) && {pb: {xs: 12.5, md: 5}}]}>
          {children}
        </Container>
      </Box>
      <Box sx={{...floatingIndicatorSx, bottom: hasActionBar ? '56px' : '2px'}}>
        <NotesSyncIndicator status={syncStatus} />
      </Box>
      {footer}
    </Box>
  );
}
