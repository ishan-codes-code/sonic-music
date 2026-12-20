// --------------------------------------------------------------------------
// Tests for app-owned playlist shuffle planning: start order, toggle on/off,
// tap reshuffle, move planning, pending-insert positions, and play-order
// slot preservation for still-downloading tracks.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner):
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   node --test /tmp/sonic-test-build/src/features/playback/utils/playOrder.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStartOrder,
  classifyPlayOrderItems,
  firstReadyInPlayOrder,
  isManualSource,
  isPlaylistOrderValid,
  mirrorPlayOrder,
  pendingInsertPosition,
  planMoves,
  planTapReshuffle,
  planToggleOff,
  planToggleOn,
  randomStartIndex,
  resolvePlaylistIndices,
  shuffleArray,
  type PendingInsertLiveItem,
  type PlayOrderItem,
  type PlayOrderMove,
} from './playOrder';

// Fisher-Yates with rand() === 0 always swaps with position 0 (deterministic);
// with rand() just under 1 it always picks j === i (identity).
const randZero = () => 0;
const randOne = () => 0.9999999;

/** Playlist song: songId at playlist index (songs are unique per playlist). */
function pl(songId: string, playlistIndex: number): PlayOrderItem {
  return { key: songId, manual: false, playlistIndex };
}

/** Manual pick (playNext / addToQueue). */
function man(key: string): PlayOrderItem {
  return { key: `man-${key}`, manual: true, playlistIndex: null };
}

/** Armed-handoff radio commit (unmapped, not a user pick). */
function ra(key: string): PlayOrderItem {
  return { key: `radio-${key}`, manual: true, playlistIndex: null, radio: true };
}

/**
 * Independent native-rule simulator: splice-remove + splice-insert at `to`
 * (final index on every platform), active index tracked through the move.
 * Returns the final key order and active index.
 */
function applyMoves(
  keys: readonly string[],
  activeIndex: number,
  moves: readonly PlayOrderMove[],
): { keys: string[]; activeIndex: number } {
  const simulated = [...keys];
  let active = activeIndex;
  for (const move of moves) {
    assert.ok(move.from >= 0 && move.from < simulated.length, 'from in bounds');
    assert.ok(move.to >= 0 && move.to < simulated.length, 'to in bounds');
    assert.notEqual(move.from, move.to, 'moves do work');
    assert.notEqual(move.from, active, 'never moves the active item');
    const [moved] = simulated.splice(move.from, 1);
    simulated.splice(move.to, 0, moved!);
    if (move.from < active) active--;
    if (move.to <= active) active++;
  }
  return { keys: simulated, activeIndex: active };
}

describe('randomStartIndex', () => {
  test('picks uniformly across the playlist', () => {
    assert.equal(randomStartIndex(4, () => 0), 0);
    assert.equal(randomStartIndex(4, () => 0.5), 2);
    assert.equal(randomStartIndex(4, () => 0.9999999), 3);
  });

  test('clamps a degenerate rand() === 1 and empty playlists', () => {
    assert.equal(randomStartIndex(4, () => 1), 3);
    assert.equal(randomStartIndex(0, () => 0.5), 0);
  });
});

describe('shuffleArray', () => {
  test('returns a permutation without touching the input', () => {
    const input = ['a', 'b', 'c', 'd'];
    const shuffled = shuffleArray(input, randZero);
    assert.deepEqual([...shuffled].sort(), ['a', 'b', 'c', 'd']);
    assert.deepEqual(input, ['a', 'b', 'c', 'd']);
  });

  test('is deterministic for a fixed rand', () => {
    assert.deepEqual(shuffleArray(['a', 'b', 'c', 'd'], randZero), [
      'b',
      'c',
      'd',
      'a',
    ]);
    assert.deepEqual(shuffleArray(['a', 'b', 'c'], randOne), ['a', 'b', 'c']);
  });
});

describe('buildStartOrder', () => {
  test('unshuffled starts keep playlist order', () => {
    assert.deepEqual(buildStartOrder(4, 0, false, randZero), [0, 1, 2, 3]);
    assert.deepEqual(buildStartOrder(4, 2, false, randZero), [0, 1, 2, 3]);
    assert.deepEqual(buildStartOrder(0, 0, false, randZero), []);
  });

  test('tapped song plays first, the rest follow shuffled', () => {
    // randZero shuffles [0,1,3] -> [1,3,0]: deterministic pin.
    assert.deepEqual(buildStartOrder(4, 2, true, randZero), [2, 1, 3, 0]);
    const order = buildStartOrder(5, 3, true, randOne);
    assert.equal(order[0], 3);
    assert.deepEqual([...order].sort((a, b) => a - b), [0, 1, 2, 3, 4]);
  });

  test('header Play with shuffle on starts on a random song', () => {
    const start = randomStartIndex(5, () => 0.5);
    const order = buildStartOrder(5, start, true, randOne);
    assert.equal(order[0], 2);
    assert.deepEqual([...order].sort((a, b) => a - b), [0, 1, 2, 3, 4]);
  });

  test('single-song playlist starts on its only song either way', () => {
    assert.deepEqual(buildStartOrder(1, 0, false, randZero), [0]);
    assert.deepEqual(buildStartOrder(1, 0, true, randZero), [0]);
  });
});

describe('firstReadyInPlayOrder', () => {
  test('scans play ranks, skipping the failed start rank', () => {
    const playOrder = [2, 0, 3, 1];
    assert.equal(firstReadyInPlayOrder(playOrder, [true, true, false, true]), 0);
    assert.equal(
      firstReadyInPlayOrder(playOrder, [false, false, false, true]),
      3,
    );
    assert.equal(
      firstReadyInPlayOrder(playOrder, [false, false, false, false]),
      -1,
    );
    // fromRank skips rank 0 (the failed tapped track).
    assert.equal(
      firstReadyInPlayOrder(playOrder, [true, true, true, true], 1),
      0,
    );
  });
});

describe('isManualSource', () => {
  test('only playNext/addToQueue picks read manual', () => {
    assert.equal(isManualSource('playNext'), true);
    assert.equal(isManualSource('addToQueue'), true);
    assert.equal(isManualSource('playlist'), false);
    assert.equal(isManualSource('play'), false);
    assert.equal(isManualSource(undefined), false);
  });
});

describe('resolvePlaylistIndices', () => {
  test('maps unique songs to their playlist index', () => {
    assert.deepEqual(
      resolvePlaylistIndices(['a', 'b', 'c'], ['a', 'b', 'c']),
      [0, 1, 2],
    );
    assert.deepEqual(
      resolvePlaylistIndices(['c', 'a'], ['a', 'b', 'c']),
      [2, 0],
    );
  });

  test('unknown or missing ids yield null', () => {
    assert.deepEqual(resolvePlaylistIndices(['x'], ['a']), [null]);
    assert.deepEqual(resolvePlaylistIndices([null], ['a']), [null]);
    // Manual picks carry unique media ids: never a playlist slot.
    assert.deepEqual(
      resolvePlaylistIndices(['a', 'b::manual-1'], ['a', 'b']),
      [0, null],
    );
  });
});

describe('classifyPlayOrderItems', () => {
  test('keys are the live media ids; mapped songs keep their slots', () => {
    const items = classifyPlayOrderItems(
      ['a', 'b', 'c'],
      [false, false, false],
      ['a', 'b', 'c'],
    );
    assert.deepEqual(
      items.map((item) => [item.key, item.manual, item.playlistIndex]),
      [
        ['a', false, 0],
        ['b', false, 1],
        ['c', false, 2],
      ],
    );
  });

  test('flagged manuals and unmapped songs stay put with the manuals', () => {
    const items = classifyPlayOrderItems(
      ['a', 'x', 'b'],
      [false, false, true],
      ['a', 'b'],
    );
    assert.deepEqual(
      items.map((item) => [item.key, item.manual, item.playlistIndex]),
      [
        ['a', false, 0],
        ['x', true, null],
        ['b', true, null],
      ],
    );
  });

  test('items without an id get a unique positional fallback key', () => {
    const items = classifyPlayOrderItems(
      ['a', null, null],
      [false, false, false],
      ['a'],
    );
    assert.deepEqual(
      items.map((item) => [item.key, item.manual, item.playlistIndex]),
      [
        ['a', false, 0],
        ['__missing-1', true, null],
        ['__missing-2', true, null],
      ],
    );
  });

  test('unmapped non-picks read radio; flagged and missing-id items do not', () => {
    const items = classifyPlayOrderItems(
      ['a', 'r1', 'b::manual-1', null],
      [false, false, true, false],
      ['a', 'b'],
    );
    assert.deepEqual(
      items.map((item) => [item.key, item.manual, item.radio ?? false]),
      [
        ['a', false, false],
        ['r1', true, true],
        ['b::manual-1', true, false],
        ['__missing-3', true, false],
      ],
    );
  });
});

/** Live queue shorthand: [songId, manual]. */
function liveQueue(
  ...entries: [string | null, boolean][]
): PendingInsertLiveItem[] {
  return entries.map(([songId, manual]) => ({ songId, manual }));
}

describe('pendingInsertPosition', () => {
  test('inserts before the first live song ranked after it, else at the end', () => {
    const songs = ['a', 'b', 'c', 'd'];
    // Live [A(active), B, C], play order [C, A, D, B]: D@3 (rank 2) lands
    // before B@1 (rank 3).
    assert.equal(
      pendingInsertPosition({
        liveItems: liveQueue(['a', false], ['b', false], ['c', false]),
        activeIndex: 0,
        playlistSongIds: songs,
        playOrder: [2, 0, 3, 1],
        playlistIndex: 3,
      }),
      1,
    );
    // Nothing ranked after it: at the end.
    assert.equal(
      pendingInsertPosition({
        liveItems: liveQueue(['a', false], ['b', false]),
        activeIndex: 0,
        playlistSongIds: songs,
        playOrder: [0, 1, 2, 3],
        playlistIndex: 3,
      }),
      2,
    );
    // Empty queue: position 0.
    assert.equal(
      pendingInsertPosition({
        liveItems: [],
        activeIndex: null,
        playlistSongIds: songs,
        playOrder: [0, 1, 2, 3],
        playlistIndex: 0,
      }),
      0,
    );
  });

  test('a removed song cannot shift the position', () => {
    // Playlist [A, B, C, D]; B was removed from the queue while C@2 was
    // still downloading. Live [A(active), D], identity order: C lands before
    // D@3 (rank 3) at position 1 — the removed B is simply not live, so it
    // cannot inflate the position the way a stale enqueued flag did.
    assert.equal(
      pendingInsertPosition({
        liveItems: liveQueue(['a', false], ['d', false]),
        activeIndex: 0,
        playlistSongIds: ['a', 'b', 'c', 'd'],
        playOrder: [0, 1, 2, 3],
        playlistIndex: 2,
      }),
      1,
    );
  });

  test('never lands ahead of the upcoming manual picks', () => {
    const songs = ['a', 'b', 'c'];
    // Live [A(active), M, B]: C@2 ranks between A and B, but the manual pick
    // holds its place — C lands after it.
    assert.equal(
      pendingInsertPosition({
        liveItems: liveQueue(['a', false], ['m::manual-1', true], ['b', false]),
        activeIndex: 0,
        playlistSongIds: songs,
        playOrder: [0, 2, 1],
        playlistIndex: 2,
      }),
      2,
    );
    // Split manual block: the rank slot is 2 (before B@1), but the floor
    // lifts past the LAST upcoming manual to 4, not just the contiguous one.
    assert.equal(
      pendingInsertPosition({
        liveItems: liveQueue(
          ['a', false],
          ['m1', true],
          ['b', false],
          ['m2', true],
        ),
        activeIndex: 0,
        playlistSongIds: songs,
        playOrder: [0, 2, 1],
        playlistIndex: 2,
      }),
      4,
    );
  });

  test('entries ranked before the current song slot before it, in play order', () => {
    // Playlist [A, B, C] started at C: A@0 and B@1 resolve while C plays.
    const songs = ['a', 'b', 'c'];
    // A resolves first: before C, at the head — no floor.
    assert.equal(
      pendingInsertPosition({
        liveItems: liveQueue(['c', false]),
        activeIndex: 0,
        playlistSongIds: songs,
        playOrder: [0, 1, 2],
        playlistIndex: 0,
      }),
      0,
    );
    // B resolves into [A, C]: between them, in play order.
    assert.equal(
      pendingInsertPosition({
        liveItems: liveQueue(['a', false], ['c', false]),
        activeIndex: 1,
        playlistSongIds: songs,
        playOrder: [0, 1, 2],
        playlistIndex: 1,
      }),
      1,
    );
  });

  test('a manual current compares against the last playlist song before it', () => {
    // Live [A, M(active), B], play order [B, C, A]: the anchor is A (rank 2);
    // C@2 (rank 1) ranks before it, so it slots before A — ahead of the
    // manual current, since the floor only binds after-ranked entries.
    assert.equal(
      pendingInsertPosition({
        liveItems: liveQueue(['a', false], ['m::manual-1', true], ['b', false]),
        activeIndex: 1,
        playlistSongIds: ['a', 'b', 'c'],
        playOrder: [1, 2, 0],
        playlistIndex: 2,
      }),
      0,
    );
    // Ranked after the anchor instead: the floor holds past the manual block.
    assert.equal(
      pendingInsertPosition({
        liveItems: liveQueue(['a', false], ['m::manual-1', true], ['b', false]),
        activeIndex: 1,
        playlistSongIds: ['a', 'b', 'c'],
        playOrder: [0, 1, 2],
        playlistIndex: 2,
      }),
      3,
    );
  });

  test('a manual current with no playlist song before it floors everything after', () => {
    // Live [M(active), A, B]: no anchor, so every entry takes the after-path —
    // C@2 (rank 0) still lands behind the manual current.
    assert.equal(
      pendingInsertPosition({
        liveItems: liveQueue(
          ['m::manual-1', true],
          ['a', false],
          ['b', false],
        ),
        activeIndex: 0,
        playlistSongIds: ['a', 'b', 'c'],
        playOrder: [2, 0, 1],
        playlistIndex: 2,
      }),
      1,
    );
  });

  test('after-ranked entries search the rank boundary from the manual floor', () => {
    // Play order [A, C, D, B], live [A(active), B, M]: C@2 and D@3 both rank
    // after the current song; each searches from the floor (past M), so the
    // played B (rank 3) cannot collapse the second landing onto the floor.
    const base = {
      activeIndex: 0 as number | null,
      playlistSongIds: ['a', 'b', 'c', 'd'],
      playOrder: [0, 2, 3, 1],
    };
    // C first: floor 3, nothing at/after it — at the end.
    assert.equal(
      pendingInsertPosition({
        ...base,
        liveItems: liveQueue(['a', false], ['b', false], ['m::manual-1', true]),
        playlistIndex: 2,
      }),
      3,
    );
    // D into [A, B, M, C]: floor 3, and C (rank 1) ranks below D (rank 2) —
    // at the end, behind C.
    assert.equal(
      pendingInsertPosition({
        ...base,
        liveItems: liveQueue(
          ['a', false],
          ['b', false],
          ['m::manual-1', true],
          ['c', false],
        ),
        playlistIndex: 3,
      }),
      4,
    );
    // Reversed: C into [A, B, M, D] lands before D (rank 2 > 1).
    assert.equal(
      pendingInsertPosition({
        ...base,
        liveItems: liveQueue(
          ['a', false],
          ['b', false],
          ['m::manual-1', true],
          ['d', false],
        ),
        playlistIndex: 2,
      }),
      3,
    );
  });

  test('an entry ranked after the current song never lands ahead of it', () => {
    // Shuffled live [C, A(active), B], play order [A, D, C, B]: the played C
    // (rank 2) ranks after D@3 (rank 1), so the rank scan finds live index 0
    // — but the floor (right after the active item, no manuals) lifts the
    // insert to 2, behind the current song.
    assert.equal(
      pendingInsertPosition({
        liveItems: liveQueue(['c', false], ['a', false], ['b', false]),
        activeIndex: 1,
        playlistSongIds: ['a', 'b', 'c', 'd'],
        playOrder: [0, 3, 2, 1],
        playlistIndex: 3,
      }),
      2,
    );
  });

  test('a resolving list song never lands after committed radio', () => {
    // List [A, B, C], live [A(active), B, R1, R2] with R1/R2 armed radio:
    // C@2 (rank 2, after everything) caps before R1 at position 2 — without
    // the cap it would land at the end, after radio.
    assert.equal(
      pendingInsertPosition({
        liveItems: liveQueue(
          ['a', false],
          ['b', false],
          ['r1', false],
          ['r2', false],
        ),
        activeIndex: 0,
        playlistSongIds: ['a', 'b', 'c'],
        playOrder: [0, 1, 2],
        playlistIndex: 2,
      }),
      2,
    );
  });

  test('the radio cap ignores manuals, missing ids, and before-ranked slots', () => {
    // Before-ranked entry: B@1 (rank 1) with active C@2 lands before the
    // current song at position 1 — the trailing radio never matters.
    assert.equal(
      pendingInsertPosition({
        liveItems: liveQueue(
          ['a', false],
          ['c', false],
          ['r1', false],
        ),
        activeIndex: 1,
        playlistSongIds: ['a', 'b', 'c'],
        playOrder: [0, 1, 2],
        playlistIndex: 1,
      }),
      1,
    );
    // A null id and a flagged manual ahead of the radio do not cap: D@3
    // still caps at the radio index (3), past both.
    assert.equal(
      pendingInsertPosition({
        liveItems: liveQueue(
          ['a', false],
          [null, false],
          ['m1', true],
          ['r1', false],
        ),
        activeIndex: 0,
        playlistSongIds: ['a', 'b', 'c', 'd'],
        playOrder: [0, 1, 2, 3],
        playlistIndex: 3,
      }),
      3,
    );
  });

  test('rejects an invalid play order or an out-of-range entry', () => {
    const base = {
      liveItems: liveQueue(['a', false]),
      activeIndex: 0 as number | null,
      playlistSongIds: ['a', 'b'],
      playOrder: [0, 1],
      playlistIndex: 1,
    };
    assert.equal(pendingInsertPosition(base), 1);
    assert.throws(
      () => pendingInsertPosition({ ...base, playOrder: [0, 0] }),
      /permutation/,
    );
    assert.throws(
      () => pendingInsertPosition({ ...base, playlistIndex: 2 }),
      /outside the play order/,
    );
  });
});

describe('isPlaylistOrderValid', () => {
  test('accepts permutations of [0, total)', () => {
    assert.equal(isPlaylistOrderValid([0, 1, 2], 3), true);
    assert.equal(isPlaylistOrderValid([2, 0, 1], 3), true);
    assert.equal(isPlaylistOrderValid([], 0), true);
  });

  test('rejects anything else', () => {
    assert.equal(isPlaylistOrderValid([0, 1], 3), false);
    assert.equal(isPlaylistOrderValid([0, 1, 1], 3), false);
    assert.equal(isPlaylistOrderValid([0, 1, 3], 3), false);
    assert.equal(isPlaylistOrderValid([0, 1, -1], 3), false);
    assert.equal(isPlaylistOrderValid([0, 1, 1.5], 3), false);
    assert.equal(isPlaylistOrderValid(undefined, 3), false);
  });
});

describe('mirrorPlayOrder', () => {
  test('refills live slots in the new live order', () => {
    assert.deepEqual(mirrorPlayOrder([0, 1, 2], [2, 0, 1]), [2, 0, 1]);
  });

  test('pending and removed slots keep their place', () => {
    // Play order [C, A, D-pending, B]: reshuffling live [A, B, C] to [B, C, A]
    // refills ranks 0, 1, 3 — D keeps rank 2.
    assert.deepEqual(mirrorPlayOrder([2, 0, 3, 1], [1, 2, 0]), [1, 2, 3, 0]);
    // Removed-from-queue slot 1 keeps its place while live [A, C] swap.
    assert.deepEqual(mirrorPlayOrder([0, 1, 2], [2, 0]), [2, 1, 0]);
  });

  test('drawer tap: the moved song takes the rank after the active one', () => {
    // Live [A, B(active), C, D], tap D -> [A, B, D, C].
    assert.deepEqual(mirrorPlayOrder([0, 1, 2, 3], [0, 1, 3, 2]), [0, 1, 3, 2]);
  });

  test('throws rather than duplicating a song or slotting an unknown one', () => {
    assert.throws(() => mirrorPlayOrder([0, 1, 2], [0, 1, 1]), /duplicate/);
    assert.throws(() => mirrorPlayOrder([0, 1, 2], [0, 1, 5]), /live slots/);
  });
});

describe('planMoves', () => {
  test('no-op order emits no moves', () => {
    assert.deepEqual(planMoves(['a', 'b'], 0, ['a', 'b']), []);
  });

  test('adjacent upcoming swap emits one backward move', () => {
    assert.deepEqual(planMoves(['a', 'b', 'c', 'd'], 1, ['a', 'c', 'b', 'd']), [
      { from: 2, to: 1 },
    ]);
  });

  test('active shifts right as items move before it', () => {
    const moves = planMoves(['a', 'b', 'c'], 0, ['b', 'c', 'a']);
    assert.deepEqual(moves, [
      { from: 1, to: 0 },
      { from: 2, to: 1 },
    ]);
    const final = applyMoves(['a', 'b', 'c'], 0, moves);
    assert.deepEqual(final.keys, ['b', 'c', 'a']);
    assert.equal(final.activeIndex, 2);
  });

  test('active shifts left as items move past it, untouched itself', () => {
    const moves = planMoves(
      ['p1', 'p2', 'a', 'b'],
      2,
      ['a', 'p1', 'p2', 'b'],
    );
    assert.deepEqual(moves, [
      { from: 0, to: 2 },
      { from: 0, to: 1 },
      { from: 2, to: 1 },
    ]);
    const final = applyMoves(['p1', 'p2', 'a', 'b'], 2, moves);
    assert.deepEqual(final.keys, ['a', 'p1', 'p2', 'b']);
    assert.equal(final.activeIndex, 0);
  });

  test('pinned permutations land exactly, active identity preserved', () => {
    const cases: { live: string[]; active: number; desired: string[] }[] = [
      { live: ['a', 'b', 'c', 'd', 'e'], active: 2, desired: ['e', 'd', 'c', 'b', 'a'] },
      { live: ['a', 'b', 'c', 'd', 'e'], active: 0, desired: ['b', 'c', 'd', 'e', 'a'] },
      { live: ['a', 'b', 'c', 'd', 'e'], active: 4, desired: ['e', 'a', 'b', 'c', 'd'] },
      { live: ['a', 'b', 'c', 'd', 'e', 'f'], active: 3, desired: ['c', 'a', 'f', 'd', 'b', 'e'] },
      { live: ['x'], active: 0, desired: ['x'] },
    ];
    for (const { live, active, desired } of cases) {
      const moves = planMoves(live, active, desired);
      const final = applyMoves(live, active, moves);
      assert.deepEqual(final.keys, desired);
      assert.equal(final.keys[final.activeIndex], live[active]);
    }
  });

  test('throws on caller bugs instead of a wrong order', () => {
    assert.throws(() => planMoves(['a'], 0, ['a', 'b']), /length/);
    assert.throws(() => planMoves(['a', 'b'], 0, ['a', 'c']), /permutation/);
    assert.throws(() => planMoves(['a', 'a'], 0, ['a', 'a']), /duplicate/);
    assert.throws(() => planMoves(['a'], 1, ['a']), /active index/);
    assert.throws(() => planMoves(['a'], -1, ['a']), /active index/);
  });
});

describe('planToggleOn', () => {
  test('played songs stay; upcoming playlist songs reshuffle', () => {
    const items = [pl('a', 0), pl('b', 1), pl('c', 2), pl('d', 3)];
    const plan = planToggleOn({
      items,
      activeIndex: 1,
      playOrder: [0, 1, 2, 3],
      rand: randZero,
    });
    // randZero shuffles [c, d] -> [d, c].
    const final = applyMoves(
      items.map((item) => item.key),
      1,
      plan.moves,
    );
    assert.deepEqual(final.keys, ['a', 'b', 'd', 'c']);
    assert.equal(final.activeIndex, 1);
    assert.deepEqual(plan.playOrder, [0, 1, 3, 2]);
    for (const move of plan.moves) {
      assert.ok(move.to > 1, 'no move touches the played prefix');
    }
  });

  test('upcoming manuals stay first in their order', () => {
    const items = [
      pl('a', 0),
      pl('b', 1),
      man('1'),
      pl('c', 2),
      man('2'),
      pl('d', 3),
    ];
    const plan = planToggleOn({
      items,
      activeIndex: 1,
      playOrder: [0, 1, 2, 3],
      rand: randOne,
    });
    const final = applyMoves(
      items.map((item) => item.key),
      1,
      plan.moves,
    );
    assert.deepEqual(final.keys, [
      'a',
      'b',
      'man-1',
      'man-2',
      'c',
      'd',
    ]);
    assert.deepEqual(plan.playOrder, [0, 1, 2, 3]);
  });

  test('armed radio pins after all list songs, never with the manuals', () => {
    const items = [pl('a', 0), pl('b', 1), ra('1'), pl('c', 2)];
    const plan = planToggleOn({
      items,
      activeIndex: 0,
      playOrder: [0, 1, 2],
      rand: randOne,
    });
    const final = applyMoves(
      items.map((item) => item.key),
      0,
      plan.moves,
    );
    assert.deepEqual(final.keys, ['a', 'b', 'c', 'radio-1']);
    assert.equal(final.activeIndex, 0);
    assert.deepEqual(plan.playOrder, [0, 1, 2]);
  });

  test('nothing upcoming means no moves and an untouched order', () => {
    const items = [pl('a', 0), pl('b', 1)];
    const plan = planToggleOn({
      items,
      activeIndex: 1,
      playOrder: [0, 1],
      rand: randZero,
    });
    assert.deepEqual(plan.moves, []);
    assert.deepEqual(plan.playOrder, [0, 1]);
  });

  test('single-song playlist toggles on silently', () => {
    const items = [pl('a', 0)];
    const plan = planToggleOn({
      items,
      activeIndex: 0,
      playOrder: [0],
      rand: randZero,
    });
    assert.deepEqual(plan.moves, []);
    assert.deepEqual(plan.playOrder, [0]);
  });

  test('still-downloading songs shuffle with the same rules as ready ones', () => {
    // Live [A(active), B, C], D@3 still downloading at rank 3.
    const items = [pl('a', 0), pl('b', 1), pl('c', 2)];
    const plan = planToggleOn({
      items,
      activeIndex: 0,
      playOrder: [0, 1, 2, 3],
      rand: randZero,
    });
    // Ranks 1..3 ([1, 2, 3]) shuffle to [2, 3, 1]: live upcoming by rank is
    // [C, B] and D takes rank 2.
    const final = applyMoves(
      items.map((item) => item.key),
      0,
      plan.moves,
    );
    assert.deepEqual(final.keys, ['a', 'c', 'b']);
    assert.deepEqual(plan.playOrder, [0, 2, 3, 1]);
    // D@3 (rank 2) inserts before B@1 (rank 3): position 2.
    assert.equal(
      pendingInsertPosition({
        liveItems: liveQueue(['a', false], ['c', false], ['b', false]),
        activeIndex: 0,
        playlistSongIds: ['a', 'b', 'c', 'd'],
        playOrder: plan.playOrder,
        playlistIndex: 3,
      }),
      2,
    );
  });

  test('toggle on with a manual song playing pins the played prefix ranks', () => {
    // Playlist [A, B, C], live [A, M(active), B, C].
    const items = [pl('a', 0), man('1'), pl('b', 1), pl('c', 2)];
    const plan = planToggleOn({
      items,
      activeIndex: 1,
      playOrder: [0, 1, 2],
      rand: randZero,
    });
    // No rank for the manual current: rank 0 (A) pins, ranks 1..2 shuffle
    // to [2, 1], upcoming playlist by rank is [C, B].
    const final = applyMoves(
      items.map((item) => item.key),
      1,
      plan.moves,
    );
    assert.deepEqual(final.keys, ['a', 'man-1', 'c', 'b']);
    assert.equal(final.activeIndex, 1);
    assert.deepEqual(plan.playOrder, [0, 2, 1]);
  });

  test('planners reject a play order that is not a permutation', () => {
    const items = [pl('a', 0), pl('b', 1)];
    assert.throws(
      () =>
        planToggleOn({
          items,
          activeIndex: 0,
          playOrder: [0, 0],
          rand: randZero,
        }),
      /permutation/,
    );
    assert.throws(
      () => planToggleOff({ items, activeIndex: 0, playOrder: [0, 0] }),
      /permutation/,
    );
    assert.throws(
      () =>
        planTapReshuffle({
          items,
          activeIndex: 0,
          playOrder: [1],
          rand: randZero,
        }),
      /permutation/,
    );
  });
});

describe('planToggleOff', () => {
  test('shuffled upcoming songs return to original order around current', () => {
    const items = [pl('a', 0), pl('b', 2), pl('c', 1)];
    const plan = planToggleOff({ items, activeIndex: 1, playOrder: [0, 2, 1] });
    assert.deepEqual(plan.moves, [{ from: 2, to: 1 }]);
    const final = applyMoves(
      items.map((item) => item.key),
      1,
      plan.moves,
    );
    assert.deepEqual(final.keys, ['a', 'c', 'b']);
    assert.equal(final.activeIndex, 2);
    assert.deepEqual(plan.playOrder, [0, 1, 2]);
  });

  test('already-ordered queue toggles off silently', () => {
    const items = [pl('a', 0), pl('b', 1), pl('c', 2)];
    const plan = planToggleOff({ items, activeIndex: 1, playOrder: [0, 1, 2] });
    assert.deepEqual(plan.moves, []);
    assert.deepEqual(plan.playOrder, [0, 1, 2]);
  });

  test('upcoming manuals stay first; played manuals stay ahead of earlier songs', () => {
    const items = [
      man('0'),
      pl('c', 2),
      pl('b', 1),
      man('1'),
      pl('a', 0),
    ];
    const plan = planToggleOff({ items, activeIndex: 2, playOrder: [2, 1, 0] });
    const final = applyMoves(
      items.map((item) => item.key),
      2,
      plan.moves,
    );
    // Earlier [A] lands after the played manual (Previous walks the playlist),
    // upcoming manual stays first.
    assert.deepEqual(final.keys, ['man-0', 'a', 'b', 'man-1', 'c']);
    assert.deepEqual(plan.playOrder, [0, 1, 2]);
  });

  test('armed radio normalizes back to the tail', () => {
    const items = [pl('c', 2), pl('a', 0), ra('1'), pl('b', 1)];
    const plan = planToggleOff({
      items,
      activeIndex: 0,
      playOrder: [2, 0, 1],
    });
    const final = applyMoves(
      items.map((item) => item.key),
      0,
      plan.moves,
    );
    assert.deepEqual(final.keys, ['a', 'b', 'c', 'radio-1']);
    assert.equal(final.activeIndex, 2);
    assert.deepEqual(plan.playOrder, [0, 1, 2]);
  });

  test('current manual anchors on the last playlist song before it', () => {
    const items = [pl('a', 0), man('1'), pl('b', 2), pl('c', 1)];
    const plan = planToggleOff({ items, activeIndex: 1, playOrder: [0, 2, 1] });
    const final = applyMoves(
      items.map((item) => item.key),
      1,
      plan.moves,
    );
    assert.deepEqual(final.keys, ['a', 'man-1', 'c', 'b']);
    assert.equal(final.activeIndex, 1);
    assert.deepEqual(plan.playOrder, [0, 1, 2]);
  });

  test('current manual with no playlist song before it pushes all after', () => {
    // Index 1 is pending (not live); the order still covers all songs.
    const items = [man('0'), man('1'), pl('b', 2), pl('a', 0)];
    const plan = planToggleOff({ items, activeIndex: 1, playOrder: [2, 0, 1] });
    const final = applyMoves(
      items.map((item) => item.key),
      1,
      plan.moves,
    );
    assert.deepEqual(final.keys, ['man-0', 'man-1', 'a', 'b']);
    assert.deepEqual(plan.playOrder, [0, 1, 2]);
  });

  test('shuffled start with a pending song, toggle off, it resolves into its original place', () => {
    // Playlist [A, B, C, D], D still downloading; shuffled start on B.
    const start = buildStartOrder(4, 1, true, randZero);
    assert.deepEqual(start, [1, 2, 3, 0]);
    // Live queue mirrors it: [B(active), C, A], D pending.
    const live = classifyPlayOrderItems(
      ['b', 'c', 'a'],
      [false, false, false],
      ['a', 'b', 'c', 'd'],
    );
    const off = planToggleOff({
      items: live,
      activeIndex: 0,
      playOrder: start,
    });
    const final = applyMoves(
      live.map((item) => item.key),
      0,
      off.moves,
    );
    // Anchor B@1: earlier [A] before it, later [C] after it.
    assert.deepEqual(final.keys, ['a', 'b', 'c']);
    assert.deepEqual(off.playOrder, [0, 1, 2, 3]);
    // D@3 (rank 3) resolves after A, B, C: at the end, its original place.
    assert.equal(
      pendingInsertPosition({
        liveItems: liveQueue(['a', false], ['b', false], ['c', false]),
        activeIndex: final.activeIndex,
        playlistSongIds: ['a', 'b', 'c', 'd'],
        playOrder: off.playOrder,
        playlistIndex: 3,
      }),
      3,
    );
  });

  test('single-song playlist toggles off silently', () => {
    const items = [pl('a', 0)];
    const plan = planToggleOff({ items, activeIndex: 0, playOrder: [0] });
    assert.deepEqual(plan.moves, []);
    assert.deepEqual(plan.playOrder, [0]);
  });

  test('on-then-off round-trips the live order with a download in flight', () => {
    const live = [pl('a', 0), pl('b', 1), pl('c', 2)];
    const keys = live.map((item) => item.key);
    const on = planToggleOn({
      items: live,
      activeIndex: 0,
      playOrder: [0, 1, 2, 3],
      rand: randZero,
    });
    const shuffled = applyMoves(keys, 0, on.moves);
    assert.deepEqual(shuffled.keys, ['a', 'c', 'b']);
    assert.deepEqual(on.playOrder, [0, 2, 3, 1]);
    // Re-classify from the shuffled live order before toggling off.
    const relived = classifyPlayOrderItems(
      ['a', 'c', 'b'],
      [false, false, false],
      ['a', 'b', 'c', 'd'],
    );
    const off = planToggleOff({
      items: relived,
      activeIndex: shuffled.activeIndex,
      playOrder: on.playOrder,
    });
    const restored = applyMoves(shuffled.keys, shuffled.activeIndex, off.moves);
    assert.deepEqual(restored.keys, keys);
    assert.deepEqual(off.playOrder, [0, 1, 2, 3]);
  });
});

describe('manual copy of a playlist song', () => {
  test('only the added copy is manual; the playlist copy keeps its slot', () => {
    // Playlist [A, B]; Play Next added a second B under a unique media id.
    const items = classifyPlayOrderItems(
      ['a', 'b::manual-1', 'b'],
      [false, true, false],
      ['a', 'b'],
    );
    assert.deepEqual(
      items.map((item) => [item.key, item.manual, item.playlistIndex]),
      [
        ['a', false, 0],
        ['b::manual-1', true, null],
        ['b', false, 1],
      ],
    );
  });

  test('toggle on keeps the playlist copy slotted behind the manual one', () => {
    // Playlist [A, B, C], live [A(active), B-manual, B, C].
    const live = classifyPlayOrderItems(
      ['a', 'b::manual-1', 'b', 'c'],
      [false, true, false, false],
      ['a', 'b', 'c'],
    );
    const plan = planToggleOn({
      items: live,
      activeIndex: 0,
      playOrder: [0, 1, 2],
      rand: randZero,
    });
    // Ranks 1..2 shuffle to [2, 1]: manual first, then C, B by rank.
    const final = applyMoves(
      live.map((item) => item.key),
      0,
      plan.moves,
    );
    assert.deepEqual(final.keys, ['a', 'b::manual-1', 'c', 'b']);
    assert.deepEqual(plan.playOrder, [0, 2, 1]);
  });

  test('toggle off with the added song playing anchors on the playlist before it', () => {
    // Playlist [A, B, C], shuffled live [A, B-manual(active), C, B].
    const live = classifyPlayOrderItems(
      ['a', 'b::manual-1', 'c', 'b'],
      [false, true, false, false],
      ['a', 'b', 'c'],
    );
    const plan = planToggleOff({
      items: live,
      activeIndex: 1,
      playOrder: [0, 2, 1],
    });
    // Anchor A@0: earlier [A], later [B, C]; the manual copy stays current
    // while the playlist copy returns to its original place.
    const final = applyMoves(
      live.map((item) => item.key),
      1,
      plan.moves,
    );
    assert.deepEqual(final.keys, ['a', 'b::manual-1', 'b', 'c']);
    assert.equal(final.activeIndex, 1);
    assert.deepEqual(plan.playOrder, [0, 1, 2]);
  });
});

describe('planTapReshuffle', () => {
  test('tapped song plays; every other playlist song reshuffles after it', () => {
    // Post-skip live: [A, B(active, tapped), C, D].
    const items = [pl('a', 0), pl('b', 1), pl('c', 2), pl('d', 3)];
    const plan = planTapReshuffle({
      items,
      activeIndex: 1,
      playOrder: [0, 1, 2, 3],
      rand: randZero,
    });
    // randZero shuffles others [A, C, D] -> [C, D, A].
    const final = applyMoves(
      items.map((item) => item.key),
      1,
      plan.moves,
    );
    assert.deepEqual(final.keys, ['b', 'c', 'd', 'a']);
    assert.equal(final.activeIndex, 0);
    assert.deepEqual(plan.playOrder, [1, 2, 3, 0]);
  });

  test('upcoming manuals stay right after the tapped song', () => {
    const items = [
      pl('x', 0),
      man('0'),
      pl('b', 1),
      man('1'),
      pl('c', 2),
    ];
    const plan = planTapReshuffle({
      items,
      activeIndex: 2,
      playOrder: [0, 1, 2],
      rand: randZero,
    });
    const final = applyMoves(
      items.map((item) => item.key),
      2,
      plan.moves,
    );
    assert.deepEqual(final.keys, ['man-0', 'b', 'man-1', 'c', 'x']);
    assert.deepEqual(plan.playOrder, [1, 2, 0]);
  });

  test('armed radio pins after the reshuffled list', () => {
    const items = [pl('a', 0), pl('b', 1), ra('1'), pl('c', 2)];
    const plan = planTapReshuffle({
      items,
      activeIndex: 1,
      playOrder: [0, 1, 2],
      rand: randZero,
    });
    const final = applyMoves(
      items.map((item) => item.key),
      1,
      plan.moves,
    );
    assert.deepEqual(final.keys, ['b', 'c', 'a', 'radio-1']);
    assert.equal(final.activeIndex, 0);
    assert.deepEqual(plan.playOrder, [1, 2, 0]);
  });

  test('tapping the current song only reshuffles the upcoming list', () => {
    const items = [pl('a', 0), pl('b', 1), pl('c', 2)];
    const tap = planTapReshuffle({
      items,
      activeIndex: 0,
      playOrder: [0, 1, 2],
      rand: randZero,
    });
    const toggle = planToggleOn({
      items,
      activeIndex: 0,
      playOrder: [0, 1, 2],
      rand: randZero,
    });
    assert.deepEqual(tap, toggle);
  });

});
