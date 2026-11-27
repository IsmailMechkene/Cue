import type { ChatSummary, Message } from '../types';

export const RECENT_CHATS: ChatSummary[] = [
  { id: 'c1', title: 'Export as MP4', app: 'Cutline' },
  { id: 'c2', title: 'Freeze the top row', app: 'Sheets' },
  { id: 'c3', title: 'Night light', app: 'Settings' },
  { id: 'c4', title: 'Page numbers', app: 'Docs' },
];

export const SAMPLE_MESSAGES: Message[] = [
  { id: 'm1', from: 'me', text: 'How do I export this video as MP4?' },
  { id: 'm2', from: 'cue', text: "Click Export in the top right. I've outlined it.", action: 'Show me again' },
  { id: 'm3', from: 'me', text: 'And make it 1080p?' },
  { id: 'm4', from: 'cue', text: 'In the Export panel, set Resolution to 1080p, then click Export.', action: 'Show me again' },
];

export const SUGGESTIONS = ['Export this as MP4', 'Trim the first 5 seconds', 'Add a title'];

/** "Try asking" in a new live chat: questions that make sense in almost any app. */
export const TRY_ASKING = ['Where do I change the theme?', 'How do I export this?', 'What does this button do?', 'How do I undo that?'];
