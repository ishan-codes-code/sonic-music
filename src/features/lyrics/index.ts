// Components
export { LyricsView } from './components/LyricsView';
export { LyricsToggleButton } from './components/LyricsToggleButton';

// Hooks
export { useLyrics } from './hooks/useLyrics';

// Store
export { useLyricsViewStore } from './store/useLyricsViewStore';

// API
export { lyricsApi } from './api/lyricsApi';
export { lyricsKeys } from './api/lyricsKeys';

// Utils
export { findActiveLineIndex } from './utils/findActiveLineIndex';

// Types
export type {
  LyricsResponse,
  LyricsStatus,
  SyncedLine,
} from './types';
