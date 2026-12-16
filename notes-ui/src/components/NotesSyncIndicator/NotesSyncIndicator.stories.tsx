import type {Meta, StoryObj} from '@storybook/react-vite';

import NotesSyncIndicator from './NotesSyncIndicator';

const meta = {
  title: 'Components/NotesSyncIndicator',
  component: NotesSyncIndicator,
  args: {status: 'syncing'},
} satisfies Meta<typeof NotesSyncIndicator>;

export default meta;
type Story = StoryObj<typeof meta>;

export const InitialSync: Story = {};
export const OpeningOfflineCopy: Story = {args: {status: 'opening'}};
export const Offline: Story = {args: {status: 'offline'}};
export const NoOfflineCopy: Story = {args: {status: 'unavailable'}};
export const SyncError: Story = {args: {status: 'error'}};
