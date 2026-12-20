// --------------------------------------------------------------------------
// Tests for the lyrics line opacities: at 26sp bold the lines are WCAG AA
// Large Text, so every swept base must keep inactive lines at 3.0:1 or
// better on the hero worst-case backdrop (mid-bright #8c8c8c artwork at
// backdrop opacity over the wash TOP stop, dimmed by the hero overlay —
// the same construction as tintWorstCaseBackdrop, moved to the lyrics
// region). Also pins that 0.38 fails on the worst base, i.e. the shipped
// 0.42 sits above the 0.40 pure minimum.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner).
// NODE_PATH is needed because this suite imports tinycolor2 and the /tmp
// build sits outside the workspace's node_modules lookup path:
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   NODE_PATH=$PWD/node_modules node --test /tmp/sonic-test-build/src/features/lyrics/utils/lyricsTheme.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import tinycolor from 'tinycolor2';
import {
  BACKDROP_OPACITY,
  buildPlayerGradient,
  dimByOverlay,
  overlayAlphaAt,
  TINT_ARTWORK_WORST_CASE,
  type PlayerGradient,
  type PlayerPaletteInput,
} from '../../playback/utils/playerGradient';
import {
  LYRICS_ACTIVE_OPACITY,
  LYRICS_INACTIVE_OPACITY,
} from './lyricsTheme';

// WCAG AA Large Text threshold (26sp bold qualifies as large text).
const MIN_CONTRAST = 3.0;

const hsl = (h: number, s: number, l: number): string =>
  tinycolor({ h, s, l }).toHexString();

// Same sweep shape as playerGradient.test.ts: hues around the wheel, a
// saturation range, a lightness range, greys, black, white, null fallback.
const sweepPalette = (base: string): PlayerPaletteInput => ({
  base,
  secondary: '#2b2b2b',
});

const SWEEP: { name: string; palette: PlayerPaletteInput }[] = [
  ...[0, 60, 120, 180, 240, 300].map((h) => ({
    name: `hue ${h}°`,
    palette: sweepPalette(hsl(h, 1, 0.5)),
  })),
  ...[0.05, 0.3, 0.7, 1].map((s) => ({
    name: `saturation ${s}`,
    palette: sweepPalette(hsl(210, s, 0.5)),
  })),
  ...[0.05, 0.3, 0.5, 0.95].map((l) => ({
    name: `lightness ${l}`,
    palette: sweepPalette(hsl(210, 0.7, l)),
  })),
  { name: 'mid grey', palette: sweepPalette('#808080') },
  { name: 'warm grey', palette: sweepPalette('#8a8580') },
  { name: 'pure black', palette: sweepPalette('#000000') },
  { name: 'pure white', palette: sweepPalette('#ffffff') },
  { name: 'no-colors fallback', palette: null },
];

/** Brightest the lyrics region gets: mid-bright artwork over the wash top. */
function heroWorstCase(gradient: PlayerGradient): string {
  const overWash = tinycolor
    .mix(gradient.colors[0], TINT_ARTWORK_WORST_CASE, BACKDROP_OPACITY * 100)
    .toHexString();
  return dimByOverlay(overWash, overlayAlphaAt(0.25));
}

/** White text at an opacity, composited over the backdrop. */
function compositeText(opacity: number, backdrop: string): string {
  return tinycolor.mix(backdrop, '#FFFFFF', opacity * 100).toHexString();
}

describe('lyrics inactive-line contrast', () => {
  for (const { name, palette } of SWEEP) {
    test(`${name}: inactive line holds 3.0:1 on the hero worst case`, () => {
      const backdrop = heroWorstCase(buildPlayerGradient(palette));
      const fg = compositeText(LYRICS_INACTIVE_OPACITY, backdrop);
      assert.ok(
        tinycolor.readability(fg, backdrop) >= MIN_CONTRAST,
        `${fg} on ${backdrop} must read 3.0:1`,
      );
    });
  }

  test('0.38 fails on the worst base (the shipped value sits above the pure minimum)', () => {
    const backdrop = heroWorstCase(
      buildPlayerGradient(sweepPalette('#ffff00')),
    );
    const fg = compositeText(0.38, backdrop);
    assert.ok(
      tinycolor.readability(fg, backdrop) < MIN_CONTRAST,
      `${fg} on ${backdrop} must read below 3.0:1`,
    );
    assert.equal(
      LYRICS_INACTIVE_OPACITY,
      0.42,
      'inactive opacity stays at the shipped 0.42 (pure minimum 0.40)',
    );
  });

  test('active lines stay full white', () => {
    assert.equal(LYRICS_ACTIVE_OPACITY, 1);
  });
});
