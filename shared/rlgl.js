// shared/rlgl.js
// Red Light Green Light rules, shared by the client and the server.
//
// A match is a fixed timeline of green and red light segments built from a
// seed. The server picks the seed and sends it once; every client builds the
// same timeline, so all players see the same doll without the server having
// to send each phase change. The server uses the same timeline to check moves.
//
// This module must stay free of browser, Three.js and Socket.IO code so it can
// also run a single-player match entirely in the browser.

export const RLGL_RULES = {
    durationMs: 45000,

    // Length of client/public/sounds/doll-song.mp3 at normal speed.
    // Green light lasts until the song ends, so update this if the file changes.
    songDurationMs: 4702,
    firstSongDelayMs: 50,
    initialSongRate: 0.8,
    songRateGrowth: 1.3,      // song speeds up by this factor every round
    minSongRate: 0.5,
    maxSongRate: 3.0,

    // Time the doll takes to turn round. Moving is safe while it turns.
    turnDurationMs: 1500,

    redLightMs: 3000,
    redLightShrinkPerRoundMs: 100,
    minRedLightMs: 1500,

    // Pause between the doll turning back and the next song
    greenWaitMs: 1500,
    greenWaitShrinkPerRoundMs: 150,
    maxGreenWaitShrinkMs: 1000,
    greenWaitJitterMs: 500,
    minGreenWaitMs: 500
}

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

/**
 * Builds the light timeline for a match. Times are in ms from match start.
 *
 * Green segment: { phase: 'greenLight', start, end, songStart, songRate, turnsIn }
 *   The song plays from songStart until end. turnsIn is true when the doll
 *   starts the segment by turning back round (every green except the first).
 * Red segment:   { phase: 'redLight', start, end, round }
 *   The doll turns for turnDurationMs, then watches until end.
 */
export function buildRLGLSchedule(seed, rules = RLGL_RULES) {
    const random = createRng(seed)
    const segments = []

    let time = 0
    let round = 0
    let songStart = rules.firstSongDelayMs

    while (time < rules.durationMs) {
        const songRate = clamp(
            rules.initialSongRate * Math.pow(rules.songRateGrowth, round),
            rules.minSongRate,
            rules.maxSongRate
        )
        const songEnd = songStart + rules.songDurationMs / songRate

        segments.push({
            phase: 'greenLight',
            start: time,
            end: songEnd,
            songStart,
            songRate,
            turnsIn: round > 0
        })

        round++
        const redMs = Math.max(
            rules.minRedLightMs,
            rules.redLightMs - round * rules.redLightShrinkPerRoundMs
        )
        segments.push({ phase: 'redLight', start: songEnd, end: songEnd + redMs, round })
        time = songEnd + redMs

        const waitMs = Math.max(
            rules.minGreenWaitMs,
            rules.greenWaitMs -
                Math.min(round * rules.greenWaitShrinkPerRoundMs, rules.maxGreenWaitShrinkMs) +
                random() * rules.greenWaitJitterMs
        )
        songStart = time + waitMs
    }

    return segments
}

/**
 * What the doll is doing at a moment in the match.
 *
 * phase:        'waiting' before the start, 'ended' once time is up,
 *               otherwise 'greenLight' or 'redLight'
 * turning:      the doll is mid-turn (moving is still safe)
 * turnProgress: 0..1 through the current turn
 * watching:     red light and the doll has finished turning: moving now
 *               gets you eliminated
 * msIntoSegment: time since the current segment began
 */
export function getLightAt(schedule, elapsedMs, rules = RLGL_RULES) {
    if (elapsedMs < 0) {
        return { phase: 'waiting', index: -1, segment: null, turning: false, turnProgress: 0, watching: false, msIntoSegment: 0 }
    }
    if (elapsedMs >= rules.durationMs) {
        return { phase: 'ended', index: -1, segment: null, turning: false, turnProgress: 0, watching: false, msIntoSegment: 0 }
    }

    const index = schedule.findIndex(s => elapsedMs >= s.start && elapsedMs < s.end)
    const segment = schedule[index]
    const msIntoSegment = elapsedMs - segment.start
    const turns = segment.phase === 'redLight' || segment.turnsIn
    const turnProgress = turns ? Math.min(msIntoSegment / rules.turnDurationMs, 1) : 1
    const turning = turns && turnProgress < 1

    return {
        phase: segment.phase,
        index,
        segment,
        turning,
        turnProgress,
        watching: segment.phase === 'redLight' && !turning,
        msIntoSegment
    }
}

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value))
}
