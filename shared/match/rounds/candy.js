// shared/match/rounds/candy.js
// Candy Carving: carve your shape out of the candy before time runs out.
// Clients send their needle movements; the server replays them through the
// shared rules to decide who finished and whose candy cracked.
import { CANDY_RULES, CANDY_SHAPES, createCarving, addSample, carvedFraction } from '../../candy.js'
import { setting } from '../settings.js'

const RULES = {
    ...CANDY_RULES,
    durationMs: setting('CANDY_DURATION_MS') || CANDY_RULES.durationMs
}

// Clients time their samples from when candy-start arrives, so they run
// behind the server. Allow a little the other way for clock jitter.
const CLOCK_SLACK_MS = 1500
const TIMEOUT_GRACE_MS = 2000

// How often each player's progress is passed on to the others
const PROGRESS_INTERVAL_MS = 400

export const candyRound = {
    setup(round, ctx) {
        const carvings = new Map()
        const shapes = {}
        ctx.alive().forEach(player => {
            const shape = CANDY_SHAPES[Math.floor(Math.random() * CANDY_SHAPES.length)]
            shapes[player.id] = shape
            carvings.set(player.id, createCarving(shape, RULES))
        })
        round.state = { carvings, shapes, startTime: 0, lastProgress: new Map() }
    },

    introData(round) {
        return { shapes: round.state.shapes }
    },

    start(round, ctx) {
        round.state.startTime = Date.now()
        ctx.emit('candy-start', { durationMs: RULES.durationMs })
        ctx.later(() => timeOut(round, ctx), RULES.durationMs + TIMEOUT_GRACE_MS)
    },

    events: {
        // { samples: [[x, y, t, down], ...] }
        'candy-trace'(round, ctx, player, data) {
            if (!round.started || player.eliminated) return
            const carving = round.state.carvings.get(player.id)
            if (!carving || carving.status !== 'carving') return

            const samples = data.samples
            if (!Array.isArray(samples) || samples.length > RULES.maxSamplesPerMessage) return
            if (carving.samples + samples.length > RULES.maxSamples) return

            const latest = Date.now() - round.state.startTime + CLOCK_SLACK_MS
            for (const sample of samples) {
                if (!Array.isArray(sample)) continue
                const [x, y, t, down] = sample
                // A sample from the future means a tampered clock; ignore the rest
                if (!(t <= latest)) break
                if (addSample(carving, { x, y, t, down: Boolean(down) }, RULES) !== 'carving') break
            }

            reportProgress(round, ctx, player, carving)

            if (carving.status === 'broken') {
                ctx.eliminate(player, 'cracked')
                checkDone(round, ctx)
            } else if (carving.status === 'done') {
                checkDone(round, ctx)
            }
        }
    },

    playerLeft(round, ctx) {
        if (round.started) checkDone(round, ctx)
    }
}

function reportProgress(round, ctx, player, carving) {
    const now = Date.now()
    const last = round.state.lastProgress.get(player.id) || 0
    if (carving.status === 'carving' && now - last < PROGRESS_INTERVAL_MS) return
    round.state.lastProgress.set(player.id, now)

    ctx.emit('candy-progress', {
        id: player.id,
        carved: Math.round(carvedFraction(carving) * 100) / 100,
        crack: Math.round(carving.crack * 100) / 100,
        status: carving.status
    })
}

// Over when every player still in has carved their shape
function checkDone(round, ctx) {
    const waiting = ctx.alive().filter(p => round.state.carvings.get(p.id)?.status === 'carving')
    if (waiting.length === 0) ctx.finish()
}

function timeOut(round, ctx) {
    ctx.alive()
        .filter(p => round.state.carvings.get(p.id)?.status !== 'done')
        .forEach(p => ctx.eliminate(p, 'timeout'))
    ctx.finish()
}
