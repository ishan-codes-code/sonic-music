import { create } from "zustand";

/** List-entry lifecycle: waiting → resolving → inserting → ready, with failed for terminal failures. */
export type ListEntryStatus =
  | "waiting"
  | "resolving"
  | "inserting"
  | "ready"
  | "failed";

export interface ListQueueEntry {
  listIndex: number;
  status: ListEntryStatus;
}

interface ListQueueState {
  entries: ListQueueEntry[];
  isActive: boolean;
  initEntries: (listIndices: number[]) => void;
  updateEntryStatus: (listIndex: number, status: ListEntryStatus) => void;
  reset: () => void;
}

// Waiting-track state for list mode (albums, remote collections, mixes).
// Mirrors useSmartQueueStore's reactive role — skip availability and the
// drawer footer subscribe to `entries` — but list entries are never dropped:
// unplayed songs stay until they resolve (failed ones retry on tap), there
// is no re-seed, and no tail trim.
export const useListQueueStore = create<ListQueueState>((set) => ({
  entries: [],
  isActive: false,

  initEntries: (listIndices) => {
    set({
      entries: listIndices.map((listIndex) => ({
        listIndex,
        status: "waiting" as const,
      })),
      isActive: true,
    });
  },

  updateEntryStatus: (listIndex, status) => {
    set((state) => ({
      entries: state.entries.map((entry) =>
        entry.listIndex === listIndex ? { ...entry, status } : entry,
      ),
    }));
  },

  reset: () => {
    set({ entries: [], isActive: false });
  },
}));
