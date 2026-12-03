// shared/match/match.js
// Runs a match: the rounds in order, with eliminations carrying over, until
// one player is left or the rounds run out.
//
// Runs on the server for online matches and in the browser for single
// player; io only needs to.(target).emit() and .except(id).
//
// Each round lives in rounds/ and is an object with:
//   setup(round, ctx)      when the round is announced (optional)
//   introData(round)       extra data for the round-intro event (optional)
//   start(round, ctx)      when the intro ends and play begins
//   events: { name(round, ctx, player, data) }   socket events it handles
//   playerLeft(round, ctx, player)                (optional)
// Rounds keep their own data in round.state and call ctx.finish() when done.
import { ROUND_INTRO_MS } from '../rounds.js'
import { ROUND_HANDLERS } from './rounds/index.js'
import { setting } from './settings.js'

const INTRO_MS = setting('ROUND_INTRO_MS') || ROUND_INTRO_MS

// Pause after a round, so players see how it ended before the next intro
const ROUND_BREAK_MS = 2500

/** Every socket event any round handles */
export const ROUND_EVENTS = [...new Set(
    Object.values(ROUND_HANDLERS).flatMap(handler => Object.keys(handler.events || {}))
)]

export function getAlivePlayers(room) {
    return Array.from(room.players.values()).filter(p => !p.eliminated)
}

const summary = (player) => ({ id: player.id, name: player.name })

/** Called when the lobby countdown ends */
export function startMatch(io, room) {
    beginRound(io, room, 0)
}

function beginRound(io, room, index) {
    const id = room.order[index]
    const handler = ROUND_HANDLERS[id]
    const round = { id, index, handler, state: {}, timers: new Set(), started: false, finished: false }
    round.ctx = createContext(io, room, round)
    room.round = round

    handler.setup?.(round, round.ctx)
    console.log(`Room ${room.id}: round ${index + 1}/${room.order.length} (${id})`)

    // The lobby countdown already introduces Red Light, Green Light
    if (index === 0 && id === 'rlgl') {
        startRound(room, round)
        return
    }

    room.phase = 'intro'
    io.to(room.id).emit('round-intro', {
        round: id,
        index,
        total: room.order.length,
        introMs: INTRO_MS,
        alive: getAlivePlayers(room).map(summary),
        ...handler.introData?.(round)
    })
    round.ctx.later(() => startRound(room, round), INTRO_MS)
}

function startRound(room, round) {
    room.phase = 'playing'
    round.started = true
    round.handler.start(round, round.ctx)
}

// What a round can do to its room
function createContext(io, room, round) {
    const active = () => room.round === round && !round.finished

    return {
        room,
        emit: (event, data) => io.to(room.id).emit(event, data),
        emitTo: (playerId, event, data) => io.to(playerId).emit(event, data),
        emitOthers: (playerId, event, data) => io.to(room.id).except(playerId).emit(event, data),
        alive: () => getAlivePlayers(room),
        isAlive: (id) => {
            const player = room.players.get(id)
            return Boolean(player && !player.eliminated)
        },

        // Sent to the whole room, including the player, who may not know yet
        eliminate(player, reason) {
            if (player.eliminated) return
            player.eliminated = true
            console.log(`Eliminated ${player.name} (${reason})`)
            io.to(room.id).emit('player-eliminated', { id: player.id, reason })
        },

        // A timer that is cancelled when the round ends. Returns a cancel function.
        later(fn, ms) {
            if (!active()) return () => {}
            const timer = setTimeout(() => {
                round.timers.delete(timer)
                if (active()) fn()
            }, ms)
            round.timers.add(timer)
            return () => {
                clearTimeout(timer)
                round.timers.delete(timer)
            }
        },

        finish: () => finishRound(io, room, round)
    }
}

function clearTimers(round) {
    round.timers.forEach(clearTimeout)
    round.timers.clear()
}

function finishRound(io, room, round) {
    if (round.finished || room.round !== round || room.phase === 'over') return
    round.finished = true
    clearTimers(round)

    const alive = getAlivePlayers(room)
    const next = round.index + 1
    if (alive.length <= 1 || next >= room.order.length) {
        endGame(io, room)
        return
    }

    room.phase = 'break'
    room.breakTimer = setTimeout(() => {
        if (room.phase === 'break') beginRound(io, room, next)
    }, ROUND_BREAK_MS)
}

/** Ends the match. Everyone still in wins. */
export function endGame(io, room) {
    if (room.phase === 'over') return
    room.phase = 'over'
    stopMatch(room)

    const winners = getAlivePlayers(room).map(summary)
    console.log(`Game over in room ${room.id}. Winners: ${winners.map(w => w.name).join(', ') || 'nobody'}`)

    io.to(room.id).emit('game-over', {
        winner: winners.length === 1 ? winners[0] : null,
        winners,
        eliminatedCount: Array.from(room.players.values()).filter(p => p.eliminated).length
    })
}

/** Stops every timer the match has running */
export function stopMatch(room) {
    clearTimeout(room.breakTimer)
    if (room.round) {
        room.round.finished = true
        clearTimers(room.round)
    }
}

/** A socket event for the current round */
export function dispatch(room, event, player, data) {
    const round = room.round
    if (!round || round.finished || room.phase === 'over') return
    const handle = round.handler.events?.[event]
    if (handle) handle(round, round.ctx, player, data && typeof data === 'object' ? data : {})
}

/** A player disconnected mid-match (already removed from room.players) */
export function playerLeft(io, room, player) {
    if (room.phase === 'over' || !room.round) return
    const round = room.round
    if (!round.finished) round.handler.playerLeft?.(round, round.ctx, player)

    // Nobody left to play against
    if (room.phase !== 'over' && getAlivePlayers(room).length <= 1) endGame(io, room)
}
