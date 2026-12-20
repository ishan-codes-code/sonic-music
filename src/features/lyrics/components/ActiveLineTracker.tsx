import { useEffect, useRef } from 'react';
import { useProgress } from '@rntp/player';
import { findActiveLineIndex } from '../utils/findActiveLineIndex';
import { shouldNotifyActiveLine } from '../utils/activeLineNotify';
import type { SyncedLine } from '../types';

/**
 * Lead time added to the playback position before the line lookup, so the
 * upcoming line highlights slightly early and masks the poll latency.
 */
export const LEAD_MS = 200;

type ActiveLineTrackerProps = {
  lines: SyncedLine[];
  onChange: (index: number) => void;
  /**
   * The index LyricsView currently holds. The tracker notifies whenever
   * the computed index differs from the HELD one (see
   * shouldNotifyActiveLine), so tracker and container can never drift —
   * a song switch or a failed tap-to-seek heals on the next honest tick.
   */
  activeIndex: number;
  /**
   * Seek-settle window (ms timestamp, owned by LyricsView): while active,
   * computed indices from stale pre-seek polls are dropped, so a
   * tap-to-seek can never snap back to the previous line. The effect
   * re-runs on every poll tick, so the first tick after the window
   * reports the settled index.
   */
  seekSettleUntilRef?: { current: number };
};

/**
 * Null-rendering leaf that follows the active synced line. Polls progress
 * at 0.25s (`useProgress` takes seconds and reports position in seconds —
 * PlayerSeek uses the same hook at 1s; see the v5 typings) and calls
 * `onChange` only when the computed index differs from the container's
 * held index (outside the settle window), so the list never re-renders
 * per tick — only when the active line actually moves.
 */
export function ActiveLineTracker({
  lines,
  onChange,
  activeIndex,
  seekSettleUntilRef,
}: ActiveLineTrackerProps) {
  const { position } = useProgress(0.25);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const index = findActiveLineIndex(lines, position * 1000, LEAD_MS);

  // `position` in the deps re-runs this on every poll tick (250ms — cheap):
  // during a seek-settle window stale ticks are dropped, and the first
  // tick after the window compares against the held index again.
  useEffect(() => {
    if (
      shouldNotifyActiveLine({
        computedIndex: index,
        heldIndex: activeIndex,
        settleUntilMs: seekSettleUntilRef?.current ?? 0,
        nowMs: Date.now(),
      })
    ) {
      onChangeRef.current(index);
    }
  }, [index, position, activeIndex, seekSettleUntilRef]);

  return null;
}
