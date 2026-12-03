// shared/match/rounds/rlgl.js
// Red Light, Green Light: cross the field, freezing whenever the doll watches.
// The server checks every move against the same timeline the clients use.
import { RLGL_RULES, buildRLGLSchedule, getLightAt, randomSeed } from '../../rlgl.js'
import { FINISH_Z, FINISH_BUFFER, PLAYER_START_Z, PLAYER_MAX_SPEED, startX } from '../../config.js'
import { setting } from '../settings.js'

// The duration can be shortened with an env var for testing
const RULES = {
    ...RLGL_RULES,
    durationMs: setting('RLGL_DURATION_MS') || RLGL_RULES.durationMs
}

// Extra time before the server times players out itself, to allow for
// network lag and slow clients
const TIMEOUT_GRACE_MS = 3000

// Clients start their timeline when game-start arrives, so they run behind the
// server by their latency, and their moves arrive later again. Only judge
// red-light movement once the doll has been watching for this long.
const RED_LIGHT_GRACE_MS = 500

// How far a player may move while the doll watches before the server
// eliminates them. Looser than the client's own check, as a backstop.
const RED_LIGHT_TOLERANCE = 0.5

// Slack for the speed check, to absorb network jitter and bursts of messages
const SPEED_SLACK_MS = 300
const SPEED_SLACK_DISTANCE = 1

// A finish claim must come from a player whose last position is this close to the line
const FINISH_TOLERANCE = 2

export const rlglRound = {
    start(round, ctx) {
        const startTime = Date.now()
        const seed = randomSeed()
        round.state = {
            startTime,
            schedule: buildRLGLSchedule(seed, RULES),
            completed: new Set()
        }

        ctx.room.players.forEach(player => {
            player.position = { x: startX(player.slot || 0), y: 0, z: PLAYER_START_Z }
            player.lastMoveTime = startTime
            player.watchAnchor = null
        })

        ctx.emit('game-start', { startTime, seed })

        // Backstop in case a client never reports its own timeout
        // (closed laptop lid, frozen tab, clock drift, tampering)
        ctx.later(() => timeOut(round, ctx), RULES.durationMs + TIMEOUT_GRACE_MS)
    },

    events: {
        'player-move'(round, ctx, player, data) {
            if (!round.started || !isValidPosition(data.position)) return
            const { completed } = round.state

            if (!player.eliminated && !completed.has(player.id)) {
                if (!isPlausibleMove(player, data.position)) {
                    // Too far, too fast: ignore it. The player's next honest update
                    // is accepted once enough time has passed to cover the distance.
                    return
                }
                if (movedWhileWatched(round, player, data.position)) {
                    player.position = data.position
                    ctx.eliminate(player, 'moved')
                    checkCompletion(round, ctx)
                    return
                }
            }

            player.position = data.position
            player.rotation = data.rotation
            player.lastMoveTime = Date.now()

            ctx.emitOthers(player.id, 'player-moved', { id: player.id, position: data.position, rotation: data.rotation })
        },

        // The client noticed it moved during red light or ran out of time
        'player-eliminated'(round, ctx, player) {
            if (!round.started || player.eliminated || round.state.completed.has(player.id)) return
            ctx.eliminate(player, 'reported')
            checkCompletion(round, ctx)
        },

        'level-complete'(round, ctx, player, data) {
            const { completed } = round.state
            if (!round.started || data.level !== 'rlgl' || player.eliminated || completed.has(player.id)) return
            if (player.position.z > FINISH_Z - FINISH_BUFFER + FINISH_TOLERANCE) {
                console.log(`Rejected finish from ${player.id}: last position z=${player.position.z}`)
                return
            }

            completed.add(player.id)
            const alive = ctx.alive()
            ctx.emitTo(player.id, 'wait-for-players', {
                completed: alive.filter(p => completed.has(p.id)).length,
                total: alive.length
            })
            checkCompletion(round, ctx)
        }
    },

    playerLeft(round, ctx) {
        if (round.started) checkCompletion(round, ctx)
    }
}

// Eliminate every player still on the field when the timer runs out
function timeOut(round, ctx) {
    ctx.alive()
        .filter(p => !round.state.completed.has(p.id))
        .forEach(p => ctx.eliminate(p, 'timeout'))
    checkCompletion(round, ctx)
}

// Once every remaining player has finished, the round is over
function checkCompletion(round, ctx) {
    const alive = ctx.alive()
    const completed = alive.filter(p => round.state.completed.has(p.id)).length

    ctx.emit('rlgl-completion-update', { completed, total: alive.length })
    if (completed >= alive.length) ctx.finish()
}

function isValidPosition(p) {
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)
}

function distance2D(a, b) {
    return Math.hypot(a.x - b.x, a.z - b.z)
}

function isPlausibleMove(player, position) {
    const elapsedMs = Date.now() - player.lastMoveTime
    const maxDistance = PLAYER_MAX_SPEED * (elapsedMs + SPEED_SLACK_MS) / 1000 + SPEED_SLACK_DISTANCE
    return distance2D(player.position, position) <= maxDistance
}

// True if the player has moved since the doll started watching them
function movedWhileWatched(round, player, position) {
    const light = getLightAt(round.state.schedule, Date.now() - round.state.startTime, RULES)
    const watchedFor = light.msIntoSegment - RULES.turnDurationMs

    if (!light.watching || watchedFor < RED_LIGHT_GRACE_MS) {
        player.watchAnchor = null
        return false
    }

    // Remember where they stood when the doll started watching
    if (!player.watchAnchor || player.watchAnchor.segment !== light.index) {
        player.watchAnchor = { segment: light.index, x: player.position.x, z: player.position.z }
    }
    return distance2D(player.watchAnchor, position) > RED_LIGHT_TOLERANCE
}
