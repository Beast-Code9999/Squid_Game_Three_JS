// shared/rounds.js
// The rounds of a match. Every match plays them in this order until one
// player is left or the rounds run out. Eliminations carry over.

export const ROUND_ORDER = ['rlgl', 'candy', 'marbles', 'stones', 'tug']

export const ROUND_NAMES = {
    rlgl: 'Red Light, Green Light',
    candy: 'Candy Carving',
    marbles: 'Marbles',
    stones: 'Stepping Stones',
    tug: 'Tug of War'
}

// How long the "next round" card shows before the round starts
export const ROUND_INTRO_MS = 8000

/** Checks a round list (e.g. from an env var) and drops unknown names */
export function parseRoundOrder(text) {
    if (!text) return ROUND_ORDER
    const rounds = String(text).split(',').map(s => s.trim()).filter(id => id in ROUND_NAMES)
    return rounds.length > 0 ? rounds : ROUND_ORDER
}
