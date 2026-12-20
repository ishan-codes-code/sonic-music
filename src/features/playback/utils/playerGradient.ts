// --------------------------------------------------------------------------
// Pure player-background math: raw vibrant color → tonal wash stops,
// readability-overlay constants, crossfade blending, and control tinting.
// No React Native imports — only tinycolor2 — so the node:test suite next
// to it executes the EXACT functions the player runs.
//
// The wash derives from the RAW vibrant base (not the darkened service
// primary, which muddies): a Spotify-style single-hue gradient, rich at
// the top and stepping down to a dark tint at the bottom — never black.
// Readability is non-negotiable: every stop is checked post-overlay
// against white text at 4.5:1, with a darken-until-pass safety net that no
// longer fires on wash outputs, and the black overlay over the blurred
// backdrop carries its own worst-case guarantee
// (see overlayWorstCaseComposite). The accent guards at 3:1, the
// UI-component standard, against the blur-inclusive worst case, recovering
// via lightening before falling back to white.
// --------------------------------------------------------------------------

import tinycolor from "tinycolor2";

/** What the builder needs — the raw vibrant base for the wash and the
 *  service secondary for the accent. Callers pass the full palette
 *  through; the darkened primary feeds nothing. */
export type PlayerPaletteInput = {
  base: string;
  secondary: string;
} | null;

export type PlayerGradient = {
  /** Per-stop colors with alpha baked in (8-digit hex), top to bottom. */
  colors: [string, string, string];
  locations: [number, number, number];
};

/** Pre-clamp HSL derivation of the wash, so tests can pin richness
 *  separately from the contrast guarantee. */
export type WashStops = {
  top: string;
  mid: string;
  bottom: string;
};

// Design: three opaque colored stops — a rich top wash, an analogous
// mid-tone for depth, and a dark tint behind the controls. Never black:
// even the bottom keeps the hue at low lightness.
const LOCATIONS: [number, number, number] = [0, 0.5, 1];
const OPAQUE = 0xff;
const MIN_CONTRAST = 4.5;
// UI-component contrast standard (text uses 4.5:1).
const MIN_COMPONENT_CONTRAST = 3;

// Wash bands: chromatic hues keep their hue with input-scaled saturation
// and per-stop lightness bands; dark inputs rise to each floor and light
// inputs are pulled to each ceiling.
const TOP_SAT_LO = 0.35;
const TOP_SAT_HI = 0.8;
const TOP_L_LO = 0.28;
const TOP_L_HI = 0.38;
const MID_L_LO = 0.2;
const MID_L_HI = 0.24;
const BOTTOM_SAT_LO = 0.4;
const BOTTOM_SAT_HI = 0.6;
const BOTTOM_L_LO = 0.08;
const BOTTOM_L_HI = 0.11;
// Below this input saturation the wash stays neutral instead of tinting.
const GREY_THRESHOLD = 0.12;
// Neutral top band for greys — the 0.28 floor is chromatic-only.
const GREY_TOP_L_LO = 0.1;
const GREY_TOP_L_HI = 0.3;
const GREY_MID_L_LO = 0.08;
const GREY_MID_L_HI = 0.2;
// Neutral bottom: a dark step, not black (~#101010).
const GREY_BOTTOM_L = 0.063;
// Analogous mid/bottom hue shift, in degrees.
const MID_HUE_SHIFT = 18;

// No-colors fallback: same dark neutral the extraction service falls back to.
const FALLBACK_BASE = "#121212";
const FALLBACK_SECONDARY = "#2b2b2b";

function toHexByte(value: number): string {
  return Math.round(value).toString(16).padStart(2, "0");
}

function sanitize(color: unknown, fallback: string): string {
  return typeof color === "string" && tinycolor(color.trim()).isValid()
    ? color.trim()
    : fallback;
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

/**
 * Derive the wash stops from a raw vibrant color in HSL. Chromatic inputs
 * keep their hue: the top scales input saturation ×1.4 into [0.35, 0.8] at
 * lightness [0.28, 0.38], the mid shifts the hue +18° at the same
 * saturation and lightness [0.20, 0.24], and the bottom keeps the mid hue
 * at saturation [0.4, 0.6] and lightness [0.08, 0.11]. Near-greys keep
 * zero saturation and step down from [0.10, 0.30] to ~#101010.
 */
export function deriveWash(base: string): WashStops {
  const { h, s, l } = tinycolor(sanitize(base, FALLBACK_BASE)).toHsl();
  if (s < GREY_THRESHOLD) {
    return {
      top: tinycolor({
        h,
        s: 0,
        l: clamp(l, GREY_TOP_L_LO, GREY_TOP_L_HI),
      }).toHexString(),
      mid: tinycolor({
        h,
        s: 0,
        l: clamp(l, GREY_MID_L_LO, GREY_MID_L_HI),
      }).toHexString(),
      bottom: tinycolor({ h, s: 0, l: GREY_BOTTOM_L }).toHexString(),
    };
  }
  const topSat = clamp(s * 1.4, TOP_SAT_LO, TOP_SAT_HI);
  const midHue = (h + MID_HUE_SHIFT) % 360;
  return {
    top: tinycolor({
      h,
      s: topSat,
      l: clamp(l, TOP_L_LO, TOP_L_HI),
    }).toHexString(),
    mid: tinycolor({
      h: midHue,
      s: topSat,
      l: clamp(l, MID_L_LO, MID_L_HI),
    }).toHexString(),
    bottom: tinycolor({
      h: midHue,
      s: clamp(s * 1.4, BOTTOM_SAT_LO, BOTTOM_SAT_HI),
      l: clamp(l, BOTTOM_L_LO, BOTTOM_L_HI),
    }).toHexString(),
  };
}

// Readability overlay over the blurred backdrop: uniform black at the top
// alpha — the minimum that holds 4.5:1 over a pure-white worst case — with
// a slight extra darkening toward the controls zone.
export const READABILITY_OVERLAY_TOP_ALPHA = 0.55;
export const READABILITY_OVERLAY_BOTTOM_ALPHA = 0.7;
export const READABILITY_OVERLAY_LOCATIONS: [number, number, number] = [
  0, 0.5, 1,
];
export const READABILITY_OVERLAY_COLORS: [string, string, string] = [
  `rgba(0,0,0,${READABILITY_OVERLAY_TOP_ALPHA})`,
  `rgba(0,0,0,${READABILITY_OVERLAY_TOP_ALPHA})`,
  `rgba(0,0,0,${READABILITY_OVERLAY_BOTTOM_ALPHA})`,
];

// Blurred-backdrop opacity over the wash — single source shared with the
// BlurredBackdrop component (imported there, never duplicated).
export const BACKDROP_OPACITY = 0.75;

/**
 * Overlay alpha at a gradient location, piecewise-linear over the overlay
 * stops (flat 0.55 across the top half, ramping to 0.7 at the bottom).
 * Endpoint constants return exactly so tests can pin them.
 */
export function overlayAlphaAt(location: number): number {
  const [, mid, end] = READABILITY_OVERLAY_LOCATIONS;
  if (location <= mid) return READABILITY_OVERLAY_TOP_ALPHA;
  if (location >= end) return READABILITY_OVERLAY_BOTTOM_ALPHA;
  const t = (location - mid) / (end - mid);
  return (
    READABILITY_OVERLAY_TOP_ALPHA +
    (READABILITY_OVERLAY_BOTTOM_ALPHA - READABILITY_OVERLAY_TOP_ALPHA) * t
  );
}

/**
 * Dim a color by an overlay alpha: rgb × (1 − alpha). The single dimming
 * implementation behind both the post-overlay composite and the tint guard.
 */
export function dimByOverlay(color: string, alpha: number): string {
  const { r, g, b } = tinycolor(color).toRgb();
  const k = 1 - alpha;
  return tinycolor({
    r: Math.round(r * k),
    g: Math.round(g * k),
    b: Math.round(b * k),
  }).toHexString();
}

/**
 * Post-overlay composite of a built stop: the stop dimmed by the overlay
 * alpha at its gradient location — what white text actually sits on.
 */
export function postOverlayComposite(
  stop: string,
  location: number,
): string {
  return dimByOverlay(stop, overlayAlphaAt(location));
}

/**
 * Safety net: darken a stop color until white text over its post-overlay
 * composite reaches 4.5:1. Returns the darkened color (alpha applied
 * separately), so the rendered composite is exactly the checked one. Hue
 * and saturation are preserved. The overlay dims every stop so much that
 * this no longer fires on wash outputs — yellow tops stay vivid — but the
 * net stays for the function contract. Terminates: post-overlay black is
 * black (21:1).
 */
function clampStop(color: string, location: number): string {
  let current = tinycolor(color);
  for (let i = 0; i < 25; i++) {
    const rendered = postOverlayComposite(current.toHexString(), location);
    if (tinycolor.readability("#FFFFFF", rendered) >= MIN_CONTRAST) {
      return current.toHexString();
    }
    current = current.darken(4);
  }
  return "#000000";
}

export function buildPlayerGradient(
  palette: PlayerPaletteInput,
): PlayerGradient {
  const wash = deriveWash(palette?.base ?? FALLBACK_BASE);
  const stop = (color: string, location: number): string =>
    clampStop(color, location) + toHexByte(OPAQUE);
  // 8-digit throughout so crossfade blends round-trip exactly.
  return {
    colors: [
      stop(wash.top, LOCATIONS[0]),
      stop(wash.mid, LOCATIONS[1]),
      stop(wash.bottom, LOCATIONS[2]),
    ],
    locations: LOCATIONS,
  };
}

/**
 * Mix two built gradients stop-by-stop at t (0 → from, 1 → to). Used when a
 * new palette lands mid-crossfade so the fade continues from exactly what's
 * on screen. Locations are design constants shared by every gradient.
 */
export function blendPlayerGradients(
  from: PlayerGradient,
  to: PlayerGradient,
  t: number,
): PlayerGradient {
  const clamped = Math.min(1, Math.max(0, t));
  const mix = (a: string, b: string): string =>
    tinycolor.mix(a, b, clamped * 100).toHex8String();
  return {
    colors: [
      mix(from.colors[0], to.colors[0]),
      mix(from.colors[1], to.colors[1]),
      mix(from.colors[2], to.colors[2]),
    ],
    locations: LOCATIONS,
  };
}

/**
 * Worst case for the overlay math: the blurred backdrop at full white, so
 * white text sits on (1 − alpha) × white. The shipped alphas must hold
 * 4.5:1 here — anything dimmer than white only reads better.
 */
export function overlayWorstCaseComposite(alpha: number): string {
  const v = Math.round(255 * (1 - alpha));
  return tinycolor({ r: v, g: v, b: v }).toHexString();
}

/** Contrast guard: keep the tint only if it reads against the backdrop. */
export function guardControlTint(tint: string, backdrop: string): string {
  return tinycolor.readability(tint, backdrop) >= MIN_COMPONENT_CONTRAST
    ? tinycolor(tint).toHexString()
    : "#FFFFFF";
}

// Weakest overlay in the controls zone: the tint guard takes the brightest
// the zone gets, so a passing tint reads everywhere below it.
const TINT_WORST_CASE_LOCATION = 0.7;

/**
 * Mid-bright artwork worst case for the tint guard. Real artwork rarely
 * sustains pure white across the whole blurred area; #8c8c8c is a bright
 * sustained tone, so guarding against it keeps saturated hues vivid
 * instead of lightening every red, blue and purple into a pastel.
 */
export const TINT_ARTWORK_WORST_CASE = "#8c8c8c";

/**
 * Worst-case tint backdrop: the mid-bright artwork tone at backdrop
 * opacity over the mid stop, then the weakest controls-zone overlay. The
 * tint must read 3:1 here.
 */
export function tintWorstCaseBackdrop(midStop: string): string {
  const overWash = tinycolor
    .mix(midStop, TINT_ARTWORK_WORST_CASE, BACKDROP_OPACITY * 100)
    .toHexString();
  return dimByOverlay(overWash, overlayAlphaAt(TINT_WORST_CASE_LOCATION));
}

// Accent recovery: a failing tint lightens in small steps (hue preserved)
// before giving up to white.
const TINT_LIGHTEN_STEP = 4;
const TINT_LIGHTEN_STEPS = 12;

/**
 * Vivid accent tint for active toggles (the seek bar stays white): the
 * service secondary taken vivid — saturation raised to at least 0.75,
 * lightness set to about 0.6 — then guarded at 3:1 (the UI-component
 * standard) against the blur-inclusive worst case. A failing tint
 * lightens in steps until it passes (hue preserved); if it never passes,
 * white. Near-grey secondaries (saturation below 0.2) invent no hue:
 * they stay neutral white. The wash itself still derives from base only.
 */
export function controlTintFor(palette: PlayerPaletteInput): string {
  const gradient = buildPlayerGradient(palette);
  const backdrop = tintWorstCaseBackdrop(gradient.colors[1]);
  const secondary = tinycolor(
    sanitize(palette?.secondary, FALLBACK_SECONDARY),
  ).toHsl();
  if (secondary.s < 0.2) {
    return "#FFFFFF";
  }
  let current = tinycolor({
    h: secondary.h,
    s: Math.max(secondary.s, 0.75),
    l: 0.6,
  });
  for (let i = 0; i <= TINT_LIGHTEN_STEPS; i++) {
    const hex = current.toHexString();
    if (tinycolor.readability(hex, backdrop) >= MIN_COMPONENT_CONTRAST) {
      return hex;
    }
    current = tinycolor(hex).lighten(TINT_LIGHTEN_STEP);
  }
  return "#FFFFFF";
}
