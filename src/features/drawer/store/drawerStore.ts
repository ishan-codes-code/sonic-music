import { create } from "zustand";
import React from "react";

interface DrawerState {
  isOpen: boolean;
  /**
   * Monotonically increasing generation of the current content, bumped on
   * every open(). GlobalBottomSheet keys/remeasures and guards stale
   * close events against it, so rapid close -> reopen cycles and
   * content swaps while open cannot race each other.
   */
  openId: number;
  content: React.ReactNode | null;
  snapPoint: string | number | (string | number)[] | undefined;
  open: (content: React.ReactNode, snapPoint?: string | number | (string | number)[]) => void;
  close: () => void;
  /**
   * Close only if `content` is still the displayed content (reference
   * equality). For async completions (e.g. FixSongDrawer POST success) that
   * must not dismiss replacement content the user navigated to meanwhile.
   */
  closeIfContent: (content: React.ReactNode) => void;
}

let closeTimer: ReturnType<typeof setTimeout> | null = null;

export const useDrawerStore = create<DrawerState>((set, get) => ({
  isOpen: false,
  openId: 0,
  content: null,
  snapPoint: undefined,
  open: (content, snapPoint) => {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
    set((s) => ({ isOpen: true, content, snapPoint, openId: s.openId + 1 }));
  },
  close: () => {
    if (closeTimer) {
      clearTimeout(closeTimer);
    }
    set({ isOpen: false });
    closeTimer = setTimeout(() => {
      set({ content: null, snapPoint: undefined });
      closeTimer = null;
    }, 350);
  },
  closeIfContent: (content) => {
    if (get().content === content) {
      get().close();
    }
  },
}));
