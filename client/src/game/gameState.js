// client/src/game/gameState.js
// Local Red Light Green Light state. The doll follows the shared timeline in
// /shared/rlgl.js, so every player in a match sees the same lights.
import { FINISH_Z, FINISH_BUFFER } from '../config/gameConfig.js'
import { RLGL_RULES, buildRLGLSchedule, getLightAt } from '@shared/rlgl.js'

// How far the player may drift while the doll watches before being caught
const MOVEMENT_THRESHOLD = 0.03

const gameState = {
    // The local player: 'waiting' | 'playing' | 'finished' | 'eliminated'
    status: 'waiting',

    // The doll: 'waiting' | 'greenLight' | 'redLight' | 'ended' (time is up)
    light: 'waiting',
    dollTurning: false,
    turnProgress: 0,
    watching: false,     // red light and the doll has finished turning

    timeRemaining: RLGL_RULES.durationMs / 1000,
    round: 0
}

let schedule = null
let matchStart = 0
let currentLight = null

// Where the player stood when the doll started watching. Movement is
// measured from here, matching the server's check.
let watchAnchor = null
let watchAnchorSegment = -1

const song = new Audio('/sounds/doll-song.mp3')
song.preload = 'auto'
song.volume = 0.5
let songSegment = -1

/**
 * Starts a match. In multiplayer the seed comes from the server; a
 * single-player match can pass any seed.
 */
function startGame(seed, startedAt = performance.now()) {
    schedule = buildRLGLSchedule(seed)
    matchStart = startedAt
    songSegment = -1
    watchAnchor = null
    watchAnchorSegment = -1
    gameState.status = 'playing'
    updateMatch(startedAt)
}

/** Advances the doll along the timeline. Call once per frame. */
function updateMatch(now = performance.now()) {
    if (!schedule) return

    const elapsed = now - matchStart
    currentLight = getLightAt(schedule, elapsed)

    gameState.light = currentLight.phase
    gameState.dollTurning = currentLight.turning
    gameState.turnProgress = currentLight.turnProgress
    gameState.watching = currentLight.watching
    gameState.timeRemaining = Math.max(0, (RLGL_RULES.durationMs - elapsed) / 1000)
    if (currentLight.segment && currentLight.phase === 'redLight') {
        gameState.round = currentLight.segment.round
    }

    updateSong(elapsed)
}

function updateSong(elapsed) {
    const segment = currentLight.segment
    const shouldPlay =
        gameState.status === 'playing' &&
        currentLight.phase === 'greenLight' &&
        elapsed >= segment.songStart

    if (!shouldPlay) {
        if (!song.paused) song.pause()
        return
    }

    if (songSegment !== currentLight.index) {
        songSegment = currentLight.index
        song.playbackRate = segment.songRate
        // Start part-way through if we are late (e.g. the tab was in the background)
        song.currentTime = ((elapsed - segment.songStart) / 1000) * segment.songRate
        song.play().catch(() => {
            // Autoplay can be blocked; the lights still follow the timeline
        })
    }
}

function stopDollSong() {
    if (!song.paused) song.pause()
}

/**
 * Returns true if the player was caught moving this frame.
 */
function checkMovement(position) {
    if (gameState.status !== 'playing' || !currentLight) return false

    if (!currentLight.watching) {
        watchAnchor = null
        return false
    }

    if (!watchAnchor || watchAnchorSegment !== currentLight.index) {
        watchAnchor = { x: position.x, z: position.z }
        watchAnchorSegment = currentLight.index
        return false
    }

    const dx = position.x - watchAnchor.x
    const dz = position.z - watchAnchor.z
    if (Math.sqrt(dx * dx + dz * dz) > MOVEMENT_THRESHOLD) {
        return eliminateLocalPlayer()
    }
    return false
}

/** Returns true if the player crossed the finish line this frame. */
function checkWinCondition(playerZ) {
    if (gameState.status !== 'playing') return false

    if (playerZ <= FINISH_Z - FINISH_BUFFER) {
        gameState.status = 'finished'
        stopDollSong()
        return true
    }
    return false
}

/** Returns true if time ran out this frame. */
function checkTimeout() {
    if (gameState.status !== 'playing' || gameState.timeRemaining > 0) return false
    return eliminateLocalPlayer()
}

/**
 * Eliminates the local player. Returns false if they were already out or
 * had finished.
 */
function eliminateLocalPlayer() {
    if (gameState.status !== 'playing') return false
    gameState.status = 'eliminated'
    stopDollSong()
    return true
}

/** Turns the doll model to match the timeline. */
function updateDoll(doll) {
    if (!doll || !doll.userData.model || !currentLight) return
    if (currentLight.phase !== 'greenLight' && currentLight.phase !== 'redLight') return

    const p = currentLight.turnProgress
    const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2

    // 0 = facing away (green light), PI = facing the players (red light)
    const [from, to] = currentLight.phase === 'redLight' ? [0, Math.PI] : [Math.PI, 0]
    doll.userData.model.rotation.y = from + (to - from) * eased
}

function resetGame() {
    schedule = null
    currentLight = null
    songSegment = -1
    watchAnchor = null
    stopDollSong()
    Object.assign(gameState, {
        status: 'waiting',
        light: 'waiting',
        dollTurning: false,
        turnProgress: 0,
        watching: false,
        timeRemaining: RLGL_RULES.durationMs / 1000,
        round: 0
    })
}

export {
    gameState,
    startGame,
    updateMatch,
    resetGame,
    checkMovement,
    checkWinCondition,
    checkTimeout,
    eliminateLocalPlayer,
    stopDollSong,
    updateDoll
}
