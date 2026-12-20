// Pure bottom-tab transition math + active-tab derivation.
//
// Bottom-tabs drives every scene's progress from -1/1 (off-screen) to 0
// (focused) and each scene's own interpolator maps that progress to style.
// The Animated interpolators in (tabs)/_layout.tsx read the SAME stop
// tables below (with extrapolate: 'clamp'), so these numeric evaluators
// model them exactly and are unit-tested instead. No React Native imports:
// this module must stay loadable by node:test.

// Scene progress domain: -1 (lower index), 0 (focused), 1 (higher index).
export const SCENE_INPUT_RANGE: [number, number, number] = [-1, 0, 1];

// Main tab switch: crossfade + slight rise.
export const TAB_SWITCH_OPACITY: [number, number, number] = [0, 1, 0];
export const TAB_SWITCH_TRANSLATE_Y: [number, number, number] = [8, 0, 8];

// Hidden detail screens (opened as tab switches, styled as pushes): slide in
// from the right with a light fade. Ends are symmetric so both directions
// read correctly: entering runs +1 -> 0 (in from the right) and leaving
// runs 0 -> +1 (out to the right, the reverse of a push).
export const DETAIL_PUSH_OPACITY: [number, number, number] = [0.4, 1, 0.4];

// Piecewise-linear interpolation over [-1, 0, 1], clamped — exactly what
// Animated.interpolate does with extrapolate: 'clamp' and no easing.
export function interpolateStops(
  progress: number,
  stops: [number, number, number],
): number {
  const p = Math.min(1, Math.max(-1, progress));
  if (p <= 0) {
    return stops[1] + (stops[0] - stops[1]) * -p;
  }
  return stops[1] + (stops[2] - stops[1]) * p;
}

export function getTabSwitchStyle(progress: number): {
  opacity: number;
  translateY: number;
} {
  return {
    opacity: interpolateStops(progress, TAB_SWITCH_OPACITY),
    translateY: interpolateStops(progress, TAB_SWITCH_TRANSLATE_Y),
  };
}

export function getDetailPushStyle(
  progress: number,
  width: number,
): {
  opacity: number;
  translateX: number;
} {
  return {
    opacity: interpolateStops(progress, DETAIL_PUSH_OPACITY),
    translateX: interpolateStops(progress, [width, 0, width]),
  };
}

// Minimal structural view of the tab state the bar actually needs.
export type TabLikeState = {
  index: number;
  routes: { name: string }[];
};

export function getActiveTabName(state: TabLikeState): string | undefined {
  return state.routes[state.index]?.name;
}
