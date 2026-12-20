// --------------------------------------------------------------------------
// Playlist form limits (zero imports): backend max lengths for the
// create/edit form + the near-the-limit counter rule.
//
// The counter stays hidden until the text is close to the cap so the common
// case shows no chrome; maxLength on the inputs enforces the cap itself.
// --------------------------------------------------------------------------

/** Backend max length for playlist names. */
export const PLAYLIST_NAME_MAX_LENGTH = 150;

/** Backend max length for playlist descriptions. */
export const PLAYLIST_DESCRIPTION_MAX_LENGTH = 255;

/** Show the counter once this many characters (or fewer) remain. */
export const CHAR_COUNTER_LEAD = 20;

/**
 * Counter copy (`"140/150"`) when `length` is within `CHAR_COUNTER_LEAD` of
 * `max`, else null (counter hidden). Pure; never throws.
 */
export function getCharCounterText(length: number, max: number): string | null {
  if (!Number.isFinite(length) || !Number.isFinite(max) || max <= 0) {
    return null;
  }
  if (length < 0 || length < max - CHAR_COUNTER_LEAD) {
    return null;
  }
  return `${Math.floor(length)}/${max}`;
}
