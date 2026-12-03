// shared/match/rounds/stones.js
// Stepping Stones: cross the bridge one player at a time, guessing which
// tile of each pair holds. Only the server knows the safe tiles.
import { STONES_RULES, LEFT, RIGHT, rowCount, buildBridge } from '../../stones.js'
import { shuffle } from '../../random.js'
import { setting } from '../settings.js'

const RULES = {
    ...STONES_RULES,
    turnMs: setting('STONES_TURN_MS') || STONES_RULES.turnMs
}

// Time for everyone left to walk across once the path is known
const WALK_ACROSS_MS = 3000

export const stonesRound = {
    setup(round, ctx) {
        const order = shuffle(ctx.alive().map(p => p.id))
        const rows = rowCount(order.length, RULES)
        round.state = {
            order,
            rows,
            bridge: buildBridge(rows),
            frontier: 0,      // first row nobody has stood on yet
            current: 0,       // index in order of the player crossing now
            turn: null,       // { playerId, row, cancelTimer }
            crossed: []
        }
    },

    introData(round) {
        return { order: round.state.order, rows: round.state.rows }
    },

    start(round, ctx) {
        ctx.emit('stones-start', { order: round.state.order, rows: round.state.rows, turnMs: RULES.turnMs })
        nextTurn(round, ctx)
    },

    events: {
        // { side: 0 (left) | 1 (right) }
        'stones-jump'(round, ctx, player, data) {
            const turn = round.state.turn
            if (!turn || turn.playerId !== player.id) return
            if (data.side !== LEFT && data.side !== RIGHT) return
            jump(round, ctx, data.side, false)
        }
    },

    playerLeft(round, ctx, player) {
        const state = round.state
        if (state.turn && state.turn.playerId === player.id) {
            state.turn.cancelTimer()
            state.turn = null
            state.current++
            ctx.later(() => nextTurn(round, ctx), 500)
        }
    }
}

function nextTurn(round, ctx) {
    const state = round.state

    // Skip anyone who left or was eliminated
    while (state.current < state.order.length && !ctx.isAlive(state.order[state.current])) {
        state.current++
    }
    const remaining = state.order.slice(state.current).filter(id => ctx.isAlive(id))

    if (remaining.length === 0) {
        ctx.finish()
        return
    }

    // Every row is known: the rest walk across
    if (state.frontier >= state.rows) {
        state.crossed.push(...remaining)
        ctx.emit('stones-crossed', { playerIds: remaining, path: state.bridge })
        ctx.later(() => ctx.finish(), WALK_ACROSS_MS)
        return
    }

    const playerId = state.order[state.current]
    state.turn = {
        playerId,
        row: state.frontier,
        cancelTimer: ctx.later(() => jump(round, ctx, Math.random() < 0.5 ? LEFT : RIGHT, true), RULES.turnMs)
    }
    ctx.emit('stones-turn', { playerId, row: state.frontier, turnMs: RULES.turnMs })
}

function jump(round, ctx, side, timedOut) {
    const state = round.state
    const { playerId, row, cancelTimer } = state.turn
    cancelTimer()
    state.turn = null

    const safe = state.bridge[row] === side
    state.frontier = row + 1
    ctx.emit('stones-result', { playerId, row, side, safe, safeSide: state.bridge[row], timedOut })

    if (safe) {
        if (state.frontier >= state.rows) {
            // Made it across
            state.crossed.push(playerId)
            state.current++
        }
    } else {
        const player = ctx.room.players.get(playerId)
        if (player) ctx.eliminate(player, 'fell')
        state.current++
    }

    ctx.later(() => nextTurn(round, ctx), RULES.jumpMs)
}
