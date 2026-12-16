import React from 'react';

import type {Decorator} from '@storybook/react-vite';

import {NotesReadOnlyContext} from '../src/ctx/NotesReadOnlyCtx';

export const withNotesReadOnly: Decorator = (Story) => (
  <NotesReadOnlyContext.Provider value>
    <Story />
  </NotesReadOnlyContext.Provider>
);
