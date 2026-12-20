// --------------------------------------------------------------------------
// Pure skip availability for the player controls (next) and the miniplayer
// swipe (next + previous). Next is disabled only when there is truly nothing
// to advance to: a real next item, any native repeat mode, or pending radio
// continuation all keep it alive. Previous exists when a real item sits
// before the active one; at the head only queue-repeat wraps to an existing
// tail (track/one-shot repeat merely restart the current item).
// Dependency-free and unit-tested; useSkipNextState() / useSkipPreviousState()
// feed these live values.
// --------------------------------------------------------------------------

import type { ExtendedRepeatMode, QueueType } from "../types";

export type SkipNextState = "enabled" | "loading" | "disabled";

export type SkipPreviousState = "enabled" | "disabled";

export function getSkipNextState(args: {
  /** Null when nothing is active (treated as before-the-head). */
  activeIndex: number | null | undefined;
  queueLength: number;
  repeatMode: ExtendedRepeatMode;
  queueType: QueueType;
  smartTracks: readonly { status: string }[];
  /** Waiting list entries (list mode only; empty otherwise). */
  listEntries?: readonly { status: string }[];
}): SkipNextState {
  const { queueLength, repeatMode, queueType, smartTracks } = args;
  if (queueLength <= 0) return "disabled";

  const activeIndex = args.activeIndex ?? -1;
  // A real next item sits after the active one.
  if (activeIndex < queueLength - 1) return "enabled";

  // Any native repeat mode handles the end of the queue (queue wraps;
  // track/one-shot repeat still advance on a manual next — native behavior
  // the client cannot observe, so the button stays alive).
  if (repeatMode !== "off") return "enabled";

  // Radio may still deliver: resolving tracks show a loading state, tracks
  // already resolved (awaiting append) behave as available. Failed-only or
  // empty means the refill is exhausted.
  if (queueType === "radio") {
    let hasReady = false;
    for (const track of smartTracks) {
      if (track.status === "enriching" || track.status === "resolving") {
        return "loading";
      }
      if (track.status === "ready") hasReady = true;
    }
    if (hasReady) return "enabled";
  }

  // List mode likewise: list entries still resolving (or waiting their turn
  // in the serial resolve chain) mean a next song is coming. Ready entries
  // are already committed to the native queue, and failed ones are skipped —
  // neither keeps the button alive.
  if (queueType === "list") {
    for (const entry of args.listEntries ?? []) {
      if (
        entry.status === "waiting" ||
        entry.status === "resolving" ||
        entry.status === "inserting"
      ) {
        return "loading";
      }
    }
  }

  return "disabled";
}

export function getSkipPreviousState(args: {
  /** Null when nothing is active (treated as before-the-head). */
  activeIndex: number | null | undefined;
  queueLength: number;
  repeatMode: ExtendedRepeatMode;
}): SkipPreviousState {
  const { queueLength, repeatMode } = args;
  if (queueLength <= 0) return "disabled";

  const activeIndex = args.activeIndex ?? -1;
  // A real previous item sits before the active one.
  if (activeIndex > 0) return "enabled";

  // At the head only queue-repeat wraps to the tail — and only when a tail
  // exists. Track/one-shot repeat merely restart the current item, so there
  // is no previous to swipe to.
  if (repeatMode === "queue" && queueLength > 1) return "enabled";

  return "disabled";
}
