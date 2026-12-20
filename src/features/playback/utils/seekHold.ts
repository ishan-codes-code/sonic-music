/**
 * Release rule for the seek bar's post-release hold. After a seek commits,
 * the 1s progress poll can still report the pre-seek position, so the
 * thumb/label hold the released value until the polled position lands
 * within tolerance of the target — or a timeout fires, whichever first.
 */
export const SEEK_HOLD_TOLERANCE_SEC = 1.5;
export const SEEK_HOLD_TIMEOUT_MS = 1500;

export function shouldReleaseSeekHold(args: {
  target: number | null;
  position: number;
  timedOut: boolean;
}): boolean {
  if (args.target === null) return false;
  if (args.timedOut) return true;
  return Math.abs(args.position - args.target) <= SEEK_HOLD_TOLERANCE_SEC;
}
