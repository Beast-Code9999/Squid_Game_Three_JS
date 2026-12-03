// shared/marbles.js
// Marbles rules, shared by the client and the server.
//
// Players are paired up and each starts with the same number of marbles.
// Every turn one player (the hider) secretly holds some of their marbles and
// the other (the guesser) bets some of theirs on odd or even. A right guess
// wins the bet from the hider; a wrong one pays it to the hider. Roles swap
// each turn. Whoever runs out of marbles is eliminated.

export const MARBLES_RULES = {
    startMarbles: 10,
    // Both players choose at the same time; a missing choice is made at random
    turnMs: 15000,
    // How long the result stays on screen before the next turn
    resultMs: 3500,
    // When the round runs out, whoever has fewer marbles is eliminated
    durationMs: 180000
}

export function isValidHide(count, hiderMarbles) {
    return Number.isInteger(count) && count >= 1 && count <= hiderMarbles
}

export function isValidGuess(bet, odd, guesserMarbles) {
    return Number.isInteger(bet) && bet >= 1 && bet <= guesserMarbles && typeof odd === 'boolean'
}

/**
 * The result of one turn. Returns the marbles each side has afterwards.
 * The bet is capped at what the losing side can pay.
 */
export function resolveTurn({ hidden, bet, odd }, hiderMarbles, guesserMarbles) {
    const correct = (hidden % 2 === 1) === odd
    const transfer = correct ? Math.min(bet, hiderMarbles) : Math.min(bet, guesserMarbles)
    return {
        correct,
        transfer,
        hider: correct ? hiderMarbles - transfer : hiderMarbles + transfer,
        guesser: correct ? guesserMarbles + transfer : guesserMarbles - transfer
    }
}

/**
 * Pairs players up in the given order. With an odd number, the last one
 * gets a bye and goes through without playing.
 */
export function pairUp(ids) {
    const pairs = []
    for (let i = 0; i + 1 < ids.length; i += 2) {
        pairs.push([ids[i], ids[i + 1]])
    }
    return { pairs, bye: ids.length % 2 === 1 ? ids[ids.length - 1] : null }
}
