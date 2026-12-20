import type { SyncedLine } from '../types';

/**
 * Index of the active synced line: the last line with `t <= positionMs +
 * leadMs`, or -1 before the first line. Pure binary search; with equal
 * timestamps the later line wins (the `<=` branch keeps scanning right).
 * `leadMs` highlights the upcoming line slightly early to mask poll latency.
 */
export function findActiveLineIndex(
  lines: SyncedLine[],
  positionMs: number,
  leadMs: number,
): number {
  const target = positionMs + leadMs;
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].t <= target) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}
