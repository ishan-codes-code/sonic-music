import { formatManualMediaId } from "../utils/streamHelpers";

// ── Queue-op lock, manual ticket chain, manual media ids ──────────
// Module-level singletons: every song card calls usePlayer() itself, so
// per-hook refs would give each card its own lock/ticket/id sequence and
// taps on different cards would not serialize/order. Each op chains onto
// the previous promise via .current; chains never reject.

// ── Mutex: serialize playNext / addToQueue ops ──────────────────────
// Module-level: every song card calls usePlayer() itself, so a per-hook
// ref would give each card its own lock and taps on different cards would
// not serialize. Each op chains onto the previous one via .current.
export const queueOpLock = { current: Promise.resolve() };

// ── Ticket chain: order manual inserts by tap order ─────────────────
// Module-level like the lock above: playNext and addToQueue share one
// chain across all hook instances. Each op takes the current tail before
// resolving, then awaits it after resolving, so inserts run in tap order
// even when a later tap resolves first. Resolves stay parallel.
export const manualTicketTail = { current: Promise.resolve() };

// ── Manual media ids ────────────────────────────────────────────
// Play Next / Add to Queue copies carry unique media ids (format owned by
// streamHelpers, defined once), so a manual copy never shares its trackMap
// entry with a playlist copy of the same song: only the added copy reads
// manual, and the playlist copy keeps its play-order slot. The queue is
// in-memory per app start, so a module counter is unique enough.
let manualMediaIdSeq = 0;

export function nextManualMediaId(songId: string): string {
  manualMediaIdSeq += 1;
  return formatManualMediaId(songId, manualMediaIdSeq);
}

// Module-scope lock runner so the reorder core below (not a hook) serializes
// with the manual ops: same chain, same never-rejects guarantee.
export async function runWithQueueOpLock(op: () => Promise<void>): Promise<void> {
  const run = queueOpLock.current.then(op);
  queueOpLock.current = run.then(
    () => undefined,
    () => undefined,
  );
  await run;
}

// ── Play order: apply a reorder plan to the live native queue ───────
// Shared core for shuffle toggles and tap reshuffles. Holds the queue-op
// lock AND the run's insert chain (strictly in that order — entry pipelines
// take the insert chain only, manual ops the queue lock only — so no cycle),
// re-reads the live queue inside both, plans from that snapshot, and applies
// moveMediaItem steps only. The active item is never selected (its index may
// shift as other items move around it); a superseding play/stop/switch aborts
// via the per-move currency check before any step can land in a replaced
// queue. A null plan (shuffle flipped back while queued) bails silently. An
// empty native queue republishes the run's order with no moves when the
// caller passes an empty-queue plan (toggles).

// ── Mutex: serialize manual queue inserts ────────────────────────
// Two quick adds must not compute the same insert index: without this,
// two addToQueue taps both land at one index and the second jumps ahead
// of the first (LIFO). Lock scope is compute + insert only — resolves
// stay parallel outside the lock, and retries re-acquire per attempt,
// so nothing can deadlock. The chain itself never rejects: a failed op
// must not wedge later ops (the caller still sees its own error).
export async function withQueueLock(op: () => Promise<void>): Promise<void> {
  await runWithQueueOpLock(op);
}

// ── Play-op counter ────────────────────────────────────────────────
// One module-level counter shared by every usePlayer() caller: play(),
// playPlaylist() and stop() bump it (nextPlayOpId), playNext()/addToQueue()
// read it (currentPlayOpId). A slow play() from one component can no
// longer take over after a newer one from another — the newer bump
// invalidates the older op's isCurrent() everywhere.
let playOpSeq = 0;

export function nextPlayOpId(): number {
  playOpSeq += 1;
  return playOpSeq;
}

export function currentPlayOpId(): number {
  return playOpSeq;
}
