// Synced-line text opacities over the immersive player backdrop.
//
// At 26sp bold the lines are WCAG AA Large Text (3.0:1 minimum), not normal
// text. Against the worst-case hero backdrop (mid-bright #8c8c8c artwork
// over the brightest wash top — the same tone tintWorstCaseBackdrop
// guards against) the pure minimum is 0.40; 0.42 is the sweep-pinned
// value with a small compositing margin, so inactive lines read clearly
// dimmer than the full-white active line. Verified by the suite next to
// this file, which sweeps every base through the playerGradient helpers.

export const LYRICS_ACTIVE_OPACITY = 1;
export const LYRICS_INACTIVE_OPACITY = 0.42;
