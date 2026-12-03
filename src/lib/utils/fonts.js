/**
 * Font faces needed for the first paint (as CSS font shorthands). Fallback fonts (e.g. emoji) are
 * left out, as they're large and only loaded if needed.
 */
const initialFonts = [
    "1em 'Noto Sans'",
    "bold 1em 'Noto Sans'",
    "1em 'JetBrains Mono'",
]

/**
 * Wait until the fonts needed for the first paint have loaded and been painted with, so that a
 * window can be shown without flashing the default font first.
 *
 * @returns {Promise<void>} Resolves once fonts are ready (or have failed to load, so a missing
 * font never stops a window from showing)
 */
export async function fontsReady() {
    // ask for the fonts explicitly, as document.fonts.ready only waits for fonts already requested
    await Promise.allSettled(
        initialFonts.map(font => document.fonts.load(font))
    )
    // wait for any other fonts which have been requested in the meantime
    await document.fonts.ready
    // wait for a frame to be painted with the fonts, so the window doesn't show a stale frame
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
}
