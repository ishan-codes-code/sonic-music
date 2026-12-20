import { create } from 'zustand';

type LyricsViewState = {
  /** True while the full-player hero shows lyrics instead of artwork. */
  visible: boolean;
  setVisible: (visible: boolean) => void;
  toggle: () => void;
};

// In-memory only: the view always opens on artwork after a restart, and
// nothing here must survive logout or a server switch.
export const useLyricsViewStore = create<LyricsViewState>((set) => ({
  visible: false,
  setVisible: (visible) => set({ visible }),
  toggle: () => set((s) => ({ visible: !s.visible })),
}));
