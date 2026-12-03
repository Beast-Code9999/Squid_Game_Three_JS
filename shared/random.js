// shared/random.js
// Seeded randomness, so the server and every client can make the same
// "random" choices from one number.

// Small, fast seeded random number generator (mulberry32).
// Returns a function giving numbers in [0, 1).
export function createRng(seed) {
    let a = seed >>> 0
    return function () {
        a = (a + 0x6D2B79F5) >>> 0
        let t = a
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

export function randomSeed() {
    return Math.floor(Math.random() * 2 ** 32)
}

/** A shuffled copy of the array (Fisher-Yates). rng defaults to Math.random. */
export function shuffle(array, rng = Math.random) {
    const copy = [...array]
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1))
        ;[copy[i], copy[j]] = [copy[j], copy[i]]
    }
    return copy
}
