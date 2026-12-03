// shared/names.js
// Player name rules, used by the main menu and enforced by the server.

export const MAX_NAME_LENGTH = 16

// Control characters, zero-width characters and text-direction overrides
const INVISIBLE_CHARACTERS = new RegExp(
    '[' +
        '\\u0000-\\u001F\\u007F-\\u009F' +  // control characters
        '\\u200B-\\u200F' +                // zero-width spaces and marks
        '\\u2028-\\u202E' +                // line/paragraph separators, direction overrides
        '\\u2066-\\u2069' +                // direction isolates
    ']',
    'g'
)

/**
 * Returns a cleaned-up name, or '' if nothing usable is left.
 * Removes invisible characters, collapses spaces and limits the length
 * (counting emoji and accented letters as one character each).
 */
export function cleanPlayerName(raw) {
    if (typeof raw !== 'string') return ''
    const cleaned = raw
        .normalize('NFC')
        .replace(INVISIBLE_CHARACTERS, '')
        .replace(/\s+/g, ' ')
        .trim()
    return Array.from(cleaned).slice(0, MAX_NAME_LENGTH).join('').trim()
}
