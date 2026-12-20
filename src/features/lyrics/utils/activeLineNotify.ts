// Pure decision for ActiveLineTracker: when may the tracker tell the
// container "the active line is now X"?
//
// The tracker compares the index it computes from the poll against the
// index the container currently holds (not against what it last sent), so
// the two can never drift apart:
// - Normal advance: computed differs from held → notify once; the
//   container then holds it, so later ticks stay silent.
// - Song change: the container resets held to -1, so the new song's first
//   computed index notifies even if it equals the previous song's last
//   index (a same-index notification after a change is a no-op for the
//   container, but the held value must move off -1).
// - Failed tap-to-seek: the tap optimistically held the tapped line,
//   after the settle window the poll still computes the old line →
//   differs from held → notify, healing the highlight.
// - Inside the seek-settle window: never notify — a stale poll tick
//   right after a tap must not snap the highlight back before the
//   seeked position's first honest tick arrives.

export interface ActiveLineNotifyInput {
  computedIndex: number;
  heldIndex: number;
  /** Epoch ms before which notifications are suppressed (seek settle). */
  settleUntilMs: number;
  nowMs: number;
}

export function shouldNotifyActiveLine({
  computedIndex,
  heldIndex,
  settleUntilMs,
  nowMs,
}: ActiveLineNotifyInput): boolean {
  if (computedIndex === heldIndex) {
    return false;
  }
  if (nowMs < settleUntilMs) {
    return false;
  }
  return true;
}
