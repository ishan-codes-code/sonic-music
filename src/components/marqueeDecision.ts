/**
 * Overflow decision for MarqueeText: scroll only when the measured single-line
 * width exceeds the container, the container has laid out, and the system does
 * not request reduced motion. The 1px tolerance keeps sub-pixel rounding from
 * starting a marquee for text that actually fits.
 */

/**
 * Mask gradient stops for the marquee copies. While scrolling, both edges
 * fade; at rest (paused, start/end holds) the left edge stays fully opaque
 * so opening characters/initials are never dimmed under the mask.
 */
export function getMarqueeMaskColors(
    showLeftFade: boolean,
): [string, string, string, string] {
    return showLeftFade
        ? ['transparent', 'black', 'black', 'transparent']
        : ['black', 'black', 'black', 'transparent'];
}
export function shouldMarquee(
    containerWidth: number,
    textWidth: number,
    reduceMotion: boolean,
): boolean {
    return (
        !reduceMotion && containerWidth > 0 && textWidth > containerWidth + 1
    );
}
