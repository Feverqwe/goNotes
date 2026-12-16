import {createContext, useContext} from 'react';

export const NotesReadOnlyContext = createContext(false);

export const useNotesReadOnly = () => useContext(NotesReadOnlyContext);
