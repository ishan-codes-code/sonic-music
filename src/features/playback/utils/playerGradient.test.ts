// --------------------------------------------------------------------------
// Tests for the player background math: every stop of every swept base
// color keeps white text at 4.5:1 or better on its post-overlay composite;
// the clamp safety net no longer fires on wash outputs (vivid yellow tops
// stay vivid); the HSL derivation keeps saturated inputs rich while greys
// stay neutral; the readability-overlay alphas hold 4.5:1 even over a
// pure-white blurred backdrop; and the accent guards at 3:1 against the
// blur-inclusive worst case, recovering via lightening before white.
//
// Run (no test runner in this repo; uses the installed tsc + node's runner).
// NODE_PATH is needed because this suite imports tinycolor2 and the /tmp
// build sits outside the workspace's node_modules lookup path:
//   npx tsc -p tsconfig.test.json --outDir /tmp/sonic-test-build
//   NODE_PATH=$PWD/node_modules node --test /tmp/sonic-test-build/src/features/playback/utils/playerGradient.test.js
//
// These files are never imported by app code, so Metro never bundles them.
// --------------------------------------------------------------------------

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import tinycolor from 'tinycolor2';
import {
  BACKDROP_OPACITY,
  blendPlayerGradients,
  buildPlayerGradient,
  controlTintFor,
  deriveWash,
  dimByOverlay,
  guardControlTint,
  overlayAlphaAt,
  overlayWorstCaseComposite,
  postOverlayComposite,
  READABILITY_OVERLAY_BOTTOM_ALPHA,
  READABILITY_OVERLAY_TOP_ALPHA,
  tintWorstCaseBackdrop,
  type PlayerPaletteInput,
} from './playerGradient';

const MIN_CONTRAST = 4.5;
const MIN_COMPONENT_CONTRAST = 3;

const hsl = (h: number, s: number, l: number): string =>
  tinycolor({ h, s, l }).toHexString();

// The wash reads base only, so the sweep carries a fixed dark secondary;
// realistic secondary shapes are covered in the controlTintFor cases.
const sweepPalette = (base: string): PlayerPaletteInput => ({
  base,
  secondary: '#2b2b2b',
});

// Hues around the wheel (full saturation, mid lightness), a saturation
// range, a lightness range, greys, black, white, and the null fallback.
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

describe('buildPlayerGradient', () => {
  for (const { name, palette } of SWEEP) {
    test(`${name}: every post-overlay stop keeps white text at 4.5:1`, () => {
      const gradient = buildPlayerGradient(palette);
      assert.equal(gradient.colors.length, 3);
      assert.deepEqual(gradient.locations, [0, 0.5, 1]);
      for (let i = 0; i < 3; i++) {
        const stop = gradient.colors[i];
        assert.ok(tinycolor(stop).isValid(), `stop ${stop} parses`);
        const rendered = postOverlayComposite(stop, gradient.locations[i]);
        const ratio = tinycolor.readability('#FFFFFF', rendered);
        assert.ok(
          ratio >= MIN_CONTRAST,
          `${name}: stop ${stop} renders as ${rendered} (${ratio.toFixed(2)}:1)`,
        );
      }
    });
  }

  test('the clamp safety net does not fire on sweep inputs', () => {
    for (const { name, palette } of SWEEP) {
      const wash = deriveWash(palette?.base ?? '#121212');
      const built = buildPlayerGradient(palette).colors;
      for (const [label, derived, stop] of [
        ['top', wash.top, built[0]],
        ['mid', wash.mid, built[1]],
        ['bottom', wash.bottom, built[2]],
      ] as const) {
        assert.equal(
          stop,
          `${derived}ff`,
          `${name} ${label}: built stop matches the derivation (no clamp)`,
        );
      }
    }
  });

  test('vivid yellow/green/cyan tops are not pushed to olive', () => {
    for (const h of [60, 120, 180]) {
      const base = hsl(h, 1, 0.5);
      const built = buildPlayerGradient(sweepPalette(base)).colors[0];
      assert.equal(built, `${deriveWash(base).top}ff`);
      const { s, l } = tinycolor(built).toHsl();
      assert.ok(
        s >= 0.75 && l >= 0.37 && l <= 0.39,
        `hue ${h}° top keeps S ${s.toFixed(2)} / L ${l.toFixed(2)}`,
      );
    }
  });

  test('bottom stop is a dark tint, never black', () => {
    for (const { name, palette } of SWEEP) {
      const gradient = buildPlayerGradient(palette);
      const { l } = tinycolor(gradient.colors[2]).toHsl();
      assert.ok(
        l >= 0.05,
        `${name}: bottom lightness ${l.toFixed(3)} stays visible`,
      );
    }
  });

  test('built tops stay colorful: saturated hues keep S >= 0.45 up top', () => {
    for (const h of [0, 60, 120, 180, 240, 300]) {
      const gradient = buildPlayerGradient(sweepPalette(hsl(h, 1, 0.5)));
      const { s } = tinycolor(gradient.colors[0]).toHsl();
      assert.ok(
        s >= 0.45,
        `hue ${h}° top stop saturation ${s.toFixed(2)} stays rich`,
      );
    }
  });

  test('malformed colors fall back instead of throwing', () => {
    const gradient = buildPlayerGradient({
      base: 'not-a-color',
      secondary: 'junk',
    });
    for (let i = 0; i < 3; i++) {
      const ratio = tinycolor.readability(
        '#FFFFFF',
        postOverlayComposite(gradient.colors[i], gradient.locations[i]),
      );
      assert.ok(ratio >= MIN_CONTRAST);
    }
  });
});

describe('deriveWash', () => {
  test('saturated inputs land in the wash band', () => {
    // The richness bar (top S >= 0.45) applies to saturated inputs: with
    // the s×1.4 mapping, s >= 0.5 lands at 0.7+, while s = 0.3 maps to 0.42
    // by design (the spec floor is 0.35) and is covered by the contrast
    // sweep instead.
    const cases = [
      ...[0, 60, 120, 180, 240, 300].map((h) => hsl(h, 1, 0.5)),
      hsl(210, 0.5, 0.5),
      hsl(210, 0.7, 0.05),
      hsl(210, 0.7, 0.95),
    ];
    for (const base of cases) {
      const { top, mid, bottom } = deriveWash(base);
      const topHsl = tinycolor(top).toHsl();
      assert.ok(
        topHsl.s >= 0.45,
        `${base} top saturation ${topHsl.s.toFixed(2)} >= 0.45`,
      );
      assert.ok(
        topHsl.l >= 0.28 - 0.005 && topHsl.l <= 0.38 + 0.005,
        `${base} top lightness ${topHsl.l.toFixed(3)} within [0.28, 0.38]`,
      );
      for (const [label, stop, lo, hi] of [
        ['mid', mid, 0.2, 0.24],
        ['bottom', bottom, 0.08, 0.11],
      ] as const) {
        const { s, l } = tinycolor(stop).toHsl();
        assert.ok(
          s >= 0.3,
          `${base} ${label} keeps a visible hue (S ${s.toFixed(2)} >= 0.3)`,
        );
        assert.ok(
          l >= lo - 0.005 && l <= hi + 0.005,
          `${base} ${label} lightness ${l.toFixed(3)} within [${lo}, ${hi}]`,
        );
      }
    }
  });

  test('mid and bottom shift the hue ~+18°', () => {
    const { top, mid, bottom } = deriveWash(hsl(200, 0.8, 0.5));
    const topHsl = tinycolor(top).toHsl();
    const midHsl = tinycolor(mid).toHsl();
    const bottomHsl = tinycolor(bottom).toHsl();
    const shift = (midHsl.h - topHsl.h + 360) % 360;
    assert.ok(
      shift >= 15 && shift <= 21,
      `hue shift ${shift.toFixed(1)}° within 15–21°`,
    );
    assert.ok(
      Math.abs(bottomHsl.h - midHsl.h) < 3,
      `bottom keeps the mid hue (Δ ${(bottomHsl.h - midHsl.h).toFixed(1)}°)`,
    );
  });

  test('greys stay neutral and step down to ~#101010', () => {
    for (const base of ['#808080', '#8a8580', '#000000', '#ffffff']) {
      const { top, mid, bottom } = deriveWash(base);
      for (const [label, stop] of [
        ['top', top],
        ['mid', mid],
        ['bottom', bottom],
      ] as const) {
        const { s } = tinycolor(stop).toHsl();
        assert.ok(
          s <= 0.1,
          `${base} ${label} saturation ${s.toFixed(3)} <= 0.1`,
        );
      }
      // The 0.28 floor is chromatic-only: neutral tops band [0.10, 0.30].
      const topL = tinycolor(top).toHsl().l;
      assert.ok(
        topL >= 0.1 - 0.005 && topL <= 0.3 + 0.005,
        `${base} neutral top lightness ${topL.toFixed(3)} within [0.10, 0.30]`,
      );
      const midL = tinycolor(mid).toHsl().l;
      assert.ok(
        midL <= topL + 0.005,
        `${base} mid ${midL.toFixed(3)} steps down from top ${topL.toFixed(3)}`,
      );
      const bottomL = tinycolor(bottom).toHsl().l;
      assert.ok(
        Math.abs(bottomL - 0.063) < 0.01,
        `${base} bottom lightness ${bottomL.toFixed(3)} lands ~#101010`,
      );
    }
  });
});

describe('blendPlayerGradients', () => {
  const from = buildPlayerGradient(sweepPalette('#ff0000'));
  const to = buildPlayerGradient(sweepPalette('#0000ff'));

  test('endpoints reproduce their inputs', () => {
    assert.deepEqual(blendPlayerGradients(from, to, 0).colors, from.colors);
    assert.deepEqual(blendPlayerGradients(from, to, 1).colors, to.colors);
  });

  test('midpoint lands between the inputs', () => {
    const mid = blendPlayerGradients(from, to, 0.5);
    for (let i = 0; i < 3; i++) {
      const channel = (hex: string): number => tinycolor(hex).toRgb().r;
      const lo = Math.min(channel(from.colors[i]), channel(to.colors[i]));
      const hi = Math.max(channel(from.colors[i]), channel(to.colors[i]));
      const value = channel(mid.colors[i]);
      assert.ok(
        value >= lo - 1 && value <= hi + 1,
        `stop ${i} red ${value} within [${lo}, ${hi}]`,
      );
    }
  });
});

describe('overlayAlphaAt', () => {
  test('flat 0.55 across the top half, ramping to 0.7 at the bottom', () => {
    assert.equal(overlayAlphaAt(0), READABILITY_OVERLAY_TOP_ALPHA);
    assert.equal(overlayAlphaAt(0.25), READABILITY_OVERLAY_TOP_ALPHA);
    assert.equal(overlayAlphaAt(0.5), READABILITY_OVERLAY_TOP_ALPHA);
    assert.equal(overlayAlphaAt(1), READABILITY_OVERLAY_BOTTOM_ALPHA);
    assert.ok(Math.abs(overlayAlphaAt(0.75) - 0.625) < 1e-9);
  });

  test('dimming matches the worst-case math', () => {
    assert.equal(dimByOverlay('#ffffff', 0.55), '#737373');
    assert.equal(
      postOverlayComposite('#ffffff', 0),
      overlayWorstCaseComposite(READABILITY_OVERLAY_TOP_ALPHA),
    );
  });
});

describe('readability overlay', () => {
  test('shipped alphas hold 4.5:1 over a pure-white backdrop', () => {
    for (const alpha of [
      READABILITY_OVERLAY_TOP_ALPHA,
      READABILITY_OVERLAY_BOTTOM_ALPHA,
    ]) {
      const worst = overlayWorstCaseComposite(alpha);
      const ratio = tinycolor.readability('#FFFFFF', worst);
      assert.ok(
        ratio >= MIN_CONTRAST,
        `alpha ${alpha}: worst case ${worst} reads ${ratio.toFixed(2)}:1`,
      );
    }
  });
});

describe('guardControlTint', () => {
  test('keeps readable tints, falls back to white', () => {
    assert.equal(guardControlTint('#e8c872', '#1a1a1a'), '#e8c872');
    assert.equal(guardControlTint('#333333', '#1a1a1a'), '#FFFFFF');
  });

  test('pins the 3:1 component threshold', () => {
    // 3.24:1 — kept at 3:1, would fall back at the 4.5:1 text standard.
    const keptRatio = tinycolor.readability('#239cc3', '#0c436e');
    assert.ok(keptRatio >= 3 && keptRatio < 4.5);
    assert.equal(guardControlTint('#239cc3', '#0c436e'), '#239cc3');
    // 2.90:1 — falls back (the dark-brown tint against its dimmed mid).
    const droppedRatio = tinycolor.readability('#9d503b', '#311705');
    assert.ok(droppedRatio < 3);
    assert.equal(guardControlTint('#9d503b', '#311705'), '#FFFFFF');
  });
});

describe('tintWorstCaseBackdrop', () => {
  test('mid-bright artwork over the mid, then the weakest controls-zone overlay', () => {
    assert.equal(BACKDROP_OPACITY, 0.75);
    assert.ok(Math.abs(overlayAlphaAt(0.7) - 0.61) < 1e-9);
    assert.equal(tintWorstCaseBackdrop('#6e330cff'), '#342e2a');
    assert.equal(tintWorstCaseBackdrop('#ffffffff'), '#424242');
  });
});

describe('controlTintFor', () => {
  // Vivid derivation: saturation raised to at least 0.75, lightness ~0.6,
  // then the 3:1 guard lightens in steps if needed. Near-grey secondaries
  // (s < 0.2) invent no hue and stay white.
  const backdropFor = (palette: PlayerPaletteInput): string =>
    tintWorstCaseBackdrop(buildPlayerGradient(palette).colors[1]);

  test('CodeRabbit palette recovers to a vivid orange at lightness 0.6', () => {
    const palette = { base: '#92400e', secondary: '#772d00' };
    const tint = controlTintFor(palette);
    assert.equal(tint, '#ff8033');
    const { h, s, l } = tinycolor(tint).toHsl();
    assert.ok(Math.abs(h - 23) < 5, `tint ${tint} keeps its hue`);
    assert.ok(s >= 0.75, `tint ${tint} is vivid`);
    assert.ok(Math.abs(l - 0.6) < 0.02, `tint ${tint} sits at l 0.6`);
    assert.ok(
      tinycolor.readability(tint, backdropFor(palette)) >=
        MIN_COMPONENT_CONTRAST,
    );
  });

  test('vivid teal and cyan recover at the 0.75 saturation floor', () => {
    for (const [palette, expected, hueLo, hueHi] of [
      [{ base: '#14b8a6', secondary: '#175e59' }, '#4ce6db', 150, 200],
      [{ base: '#06b6d4', secondary: '#155e75' }, '#4cc1e6', 180, 220],
    ] as const) {
      const tint = controlTintFor(palette);
      assert.equal(tint, expected);
      assert.notEqual(tint, '#FFFFFF');
      const { h, s } = tinycolor(tint).toHsl();
      assert.ok(s >= 0.6, `tint ${tint} keeps saturation`);
      assert.ok(h > hueLo && h < hueHi, `tint ${tint} keeps its hue`);
      assert.ok(
        tinycolor.readability(tint, backdropFor(palette)) >=
          MIN_COMPONENT_CONTRAST,
      );
    }
  });

  test('dark browns recover vivid, hue kept, guard lightening only', () => {
    for (const [palette, expected, hue] of [
      [{ base: '#c0392b', secondary: '#5a2e22' }, '#e66d4c', 13],
      [{ base: '#92400e', secondary: '#3f2417' }, '#e67e4c', 17],
    ] as const) {
      const tint = controlTintFor(palette);
      assert.equal(tint, expected);
      const { h, s } = tinycolor(tint).toHsl();
      assert.ok(Math.abs(h - hue) < 5, `tint ${tint} keeps its hue`);
      assert.ok(s >= 0.6, `tint ${tint} is vivid`);
      assert.ok(
        tinycolor.readability(tint, backdropFor(palette)) >=
          MIN_COMPONENT_CONTRAST,
      );
    }
  });

  test('muted chromatic secondaries get their saturation raised', () => {
    // Source saturation ~0.30: below the floor, so the tint is rebuilt at
    // 0.75 instead of staying muted.
    const palette = { base: '#8a6d4b', secondary: '#8a6d4b' };
    assert.ok(tinycolor(palette.secondary).toHsl().s < 0.75);
    const tint = controlTintFor(palette);
    assert.equal(tint, '#e69f4c');
    assert.ok(tinycolor(tint).toHsl().s >= 0.6);
    assert.ok(
      tinycolor.readability(tint, backdropFor(palette)) >=
        MIN_COMPONENT_CONTRAST,
    );
  });

  test('near-grey secondaries invent no hue: neutral white', () => {
    for (const palette of [
      { base: '#2255cc', secondary: '#1a1a1a' },
      { base: '#808080', secondary: '#808080' },
      { base: '#2255cc', secondary: '#7a6a53' },
    ]) {
      const tint = controlTintFor(palette);
      assert.equal(tint, '#FFFFFF');
      assert.ok(tinycolor(tint).toHsl().s <= 0.1);
    }
    // No palette at all: the fallback secondary is near-grey too.
    assert.equal(controlTintFor(null), '#FFFFFF');
  });

  test('guard lightens a failing vivid start until it passes', () => {
    // Near-black navy starts vivid at l 0.6 but fails 3:1 on its backdrop;
    // the guard lightens it (hue preserved) instead of falling to white.
    const palette = { base: '#172554', secondary: '#000010' };
    const tint = controlTintFor(palette);
    assert.equal(tint, '#6f6fff');
    const { h } = tinycolor(tint).toHsl();
    assert.ok(Math.abs(h - 240) < 5, `tint ${tint} keeps its hue`);
    assert.ok(
      tinycolor.readability(tint, backdropFor(palette)) >=
        MIN_COMPONENT_CONTRAST,
    );
  });

  test('light secondaries keep their warm hue at vivid lightness', () => {
    const palette = { base: '#c0392b', secondary: '#c9905a' };
    const tint = controlTintFor(palette);
    assert.equal(tint, '#e6974c');
    const { h, s } = tinycolor(tint).toHsl();
    assert.ok(s >= 0.6, `tint ${tint} is vivid`);
    assert.ok(h < 60 && h >= 0, `tint ${tint} keeps the warm hue`);
    assert.ok(
      tinycolor.readability(tint, backdropFor(palette)) >=
        MIN_COMPONENT_CONTRAST,
    );
  });

  test('the 3:1 guard holds across the base sweep', () => {
    for (const { palette } of SWEEP) {
      const input: PlayerPaletteInput = {
        base: palette?.base ?? '#808080',
        secondary: '#175e59',
      };
      const tint = controlTintFor(input);
      assert.ok(
        tint === '#FFFFFF' ||
          tinycolor.readability(tint, backdropFor(input)) >=
            MIN_COMPONENT_CONTRAST,
        `${tint} on ${backdropFor(input)} must read 3:1`,
      );
    }
  });
});
