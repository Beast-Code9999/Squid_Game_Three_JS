// shared/stones.js
// Stepping Stones rules, shared by the client and the server.
//
// A bridge of paired tiles crosses a drop. In each pair one tile holds and
// the other breaks. Players cross one at a time in a set order, each jumping
// to the left or right tile of the next row. A wrong tile drops the player
// and shows everyone behind which tile was safe; the next player in line
// carries on from there. Once someone reaches the far side, the whole path
// is known and everyone left walks across.
//
// Only the server knows the safe tiles; clients learn them one jump at a time.

export const STONES_RULES = {
    // Time to choose a tile; after that the player jumps at random
    turnMs: 10000,
    // Pause after each jump, for the landing or the fall
    jumpMs: 1500,
    maxRows: 12
}

export const LEFT = 0
export const RIGHT = 1

/**
 * One row fewer than players, so the bridge can never claim everyone: each
 * fall reveals a row, and after (players - 1) falls the path is fully known.
 */
export function rowCount(players, rules = STONES_RULES) {
    return Math.max(1, Math.min(rules.maxRows, players - 1))
}

/** The safe side (LEFT or RIGHT) of each row */
export function buildBridge(rows, rng = Math.random) {
    return Array.from({ length: rows }, () => (rng() < 0.5 ? LEFT : RIGHT))
}
