// shared/match/rounds/tug.js
// Tug of War: a typing race. The first to type the paragraph wins the match
// and pulls everyone else off the platform.
import { setting } from '../settings.js'

// Number of paragraphs in client/src/game/tugofwar/paragraphs.js
const PARAGRAPH_COUNT = 10

// Typing starts once everyone is ready, or after this long regardless
const READY_TIMEOUT_MS = setting('TUG_READY_TIMEOUT_MS') || 30000
// If nobody finishes in this long, whoever got furthest wins
const RACE_TIMEOUT_MS = 240000
// Time between the first finisher and the result, for the others to finish
const FINISH_WAIT_MS = 5000

export const tugRound = {
    setup(round) {
        round.state = {
            ready: new Set(),
            paragraphIndex: null,
            typingStarted: false,
            progress: new Map(),   // player id -> percentage
            completions: [],
            ended: false
        }
    },

    start(round, ctx) {
        const state = round.state
        state.paragraphIndex = Math.floor(Math.random() * PARAGRAPH_COUNT)
        ctx.emit('tug-race-start', { paragraphIndex: state.paragraphIndex })

        // Players may have readied up during the intro
        checkReady(round, ctx)
        ctx.later(() => startTyping(round, ctx), READY_TIMEOUT_MS)
    },

    events: {
        // Ready-ups count from the intro onwards
        'tug-ready'(round, ctx, player) {
            if (player.eliminated) return
            round.state.ready.add(player.id)
            checkReady(round, ctx)
        },

        'tug-not-ready'(round, ctx, player) {
            round.state.ready.delete(player.id)
            checkReady(round, ctx)
        },

        'typing-progress'(round, ctx, player, data) {
            const state = round.state
            if (!state.typingStarted || player.eliminated || !Number.isFinite(data.percentage)) return
            state.progress.set(player.id, data.percentage)
            ctx.emitOthers(player.id, 'race-progress', {
                playerId: player.id,
                wordIndex: data.wordIndex,
                percentage: data.percentage
            })
        },

        'typing-complete'(round, ctx, player, data) {
            const state = round.state
            if (!state.typingStarted || state.ended || player.eliminated) return
            if (state.completions.some(c => c.playerId === player.id)) return

            const completion = {
                playerId: player.id,
                name: player.name,
                time: Number(data.time) || 0,
                wpm: Number(data.wpm) || 0,
                place: state.completions.length + 1
            }
            state.completions.push(completion)
            ctx.emit('player-finished-typing', completion)

            if (completion.place === 1) {
                ctx.later(() => endRace(round, ctx), FINISH_WAIT_MS)
            }
        }
    },

    playerLeft(round, ctx) {
        if (!round.state.ended) checkReady(round, ctx)
    }
}

function checkReady(round, ctx) {
    const state = round.state
    const alive = ctx.alive()
    const ready = alive.filter(p => state.ready.has(p.id)).length

    ctx.emit('tug-ready-update', { ready, total: alive.length })

    // The paragraph is picked when the intro ends
    if (round.started && ready >= alive.length) startTyping(round, ctx)
}

function startTyping(round, ctx) {
    const state = round.state
    if (state.typingStarted) return
    state.typingStarted = true
    ctx.emit('tug-typing-start')
    ctx.later(() => endRace(round, ctx), RACE_TIMEOUT_MS)
}

function endRace(round, ctx) {
    const state = round.state
    if (state.ended) return
    state.ended = true

    const alive = ctx.alive()
    let winner = state.completions.find(c => ctx.isAlive(c.playerId))
    if (!winner && alive.length > 0) {
        // Nobody finished: furthest along wins
        const best = alive.reduce((a, b) => ((state.progress.get(b.id) || 0) > (state.progress.get(a.id) || 0) ? b : a))
        winner = { playerId: best.id, name: best.name, time: null, wpm: null, place: 1 }
    }
    if (!winner) {
        ctx.finish()
        return
    }

    const losers = alive.filter(p => p.id !== winner.playerId)
    ctx.emit('tug-race-end', {
        winner,
        results: state.completions,
        eliminatedCount: losers.length
    })
    losers.forEach(p => ctx.eliminate(p, 'tug'))
    ctx.finish()
}
