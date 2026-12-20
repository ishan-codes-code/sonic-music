/**
 * Settle decision for the synced lyrics list: whether the next
 * active-line follow should settle at all, and whether it snaps
 * instantly (initial settle / reopen) or glides. Pure so the reopen
 * and layout-gate rules are unit-testable without rendering.
 *
 * Returns null when no settle should happen now (hidden, auto-scroll
 * paused, no active line yet, or the viewport has not laid out),
 * true to snap, false to glide.
 */
export function resolveSettleSnap(args: {
  visible: boolean;
  autoScroll: boolean;
  activeIndex: number;
  containerHeight: number;
  becameVisible: boolean;
  hasSettled: boolean;
}): boolean | null {
  if (
    !args.visible ||
    !args.autoScroll ||
    args.activeIndex < 0 ||
    args.containerHeight <= 0
  ) {
    return null;
  }
  return args.becameVisible || !args.hasSettled;
}
