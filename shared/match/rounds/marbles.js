// shared/match/rounds/marbles.js
// Marbles: players pair up and bet marbles on odd or even until one of each
// pair runs out. Choices stay on the server until both are in.
import { MARBLES_RULES, isValidHide, isValidGuess, resolveTurn, pairUp } from '../../marbles.js'
import { shuffle } from '../../random.js'
import { setting } from '../settings.js'

const RULES = {
    ...MARBLES_RULES,
    durationMs: setting('MARBLES_DURATION_MS') || MARBLES_RULES.durationMs,
    turnMs: setting('MARBLES_TURN_MS') || MARBLES_RULES.turnMs
}

const randomInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1))

export const marblesRound = {
    setup(round, ctx) {
        const { pairs, bye } = pairUp(shuffle(ctx.alive().map(p => p.id)))
        round.state = {
            bye,
            pairs: pairs.map((players, id) => ({
                id,
                players,
                marbles: { [players[0]]: RULES.startMarbles, [players[1]]: RULES.startMarbles },
                hider: players[Math.floor(Math.random() * 2)],
                turn: 0,
                choices: null,   // { hidden, bet, odd } for the current turn
                cancelTimer: null,
                over: false
            }))
        }
    },

    introData(round) {
        const { pairs, bye } = round.state
        return { pairs: pairs.map(pair => ({ id: pair.id, players: pair.players })), bye }
    },

    start(round, ctx) {
        ctx.emit('marbles-start', {
            startMarbles: RULES.startMarbles,
            turnMs: RULES.turnMs,
            durationMs: RULES.durationMs
        })
        round.state.pairs.forEach(pair => startTurn(round, ctx, pair))
        ctx.later(() => timeOut(round, ctx), RULES.durationMs)
    },

    events: {
        'marbles-hide'(round, ctx, player, data) {
            const pair = currentPair(round, player.id)
            if (!pair || pair.hider !== player.id || pair.choices.hidden != null) return
            if (!isValidHide(data.count, pair.marbles[player.id])) return

            pair.choices.hidden = data.count
            choiceMade(round, ctx, pair, player.id)
        },

        'marbles-guess'(round, ctx, player, data) {
            const pair = currentPair(round, player.id)
            if (!pair || pair.hider === player.id || pair.choices.bet != null) return
            if (!isValidGuess(data.bet, data.odd, pair.marbles[player.id])) return

            pair.choices.bet = data.bet
            pair.choices.odd = data.odd
            choiceMade(round, ctx, pair, player.id)
        }
    },

    // The one left behind wins their pair
    playerLeft(round, ctx, player) {
        const pair = round.state.pairs.find(p => !p.over && p.players.includes(player.id))
        if (!pair) return
        endPair(round, ctx, pair, other(pair, player.id), 'left')
    }
}

// The pair this player is choosing in right now, if any
function currentPair(round, playerId) {
    return round.state.pairs.find(p => !p.over && p.choices && p.players.includes(playerId))
}

const other = (pair, id) => pair.players.find(p => p !== id)

function startTurn(round, ctx, pair) {
    if (pair.over) return
    pair.turn++
    pair.choices = { hidden: null, bet: null, odd: null }

    ctx.emit('marbles-turn', {
        pairId: pair.id,
        turn: pair.turn,
        hiderId: pair.hider,
        guesserId: other(pair, pair.hider),
        marbles: pair.marbles,
        turnMs: RULES.turnMs
    })

    pair.cancelTimer = ctx.later(() => resolve(round, ctx, pair), RULES.turnMs)
}

function choiceMade(round, ctx, pair, playerId) {
    // Tell everyone a choice is in, but not what it was
    ctx.emit('marbles-chosen', { pairId: pair.id, playerId })
    const { hidden, bet } = pair.choices
    if (hidden != null && bet != null) resolve(round, ctx, pair)
}

function resolve(round, ctx, pair) {
    pair.cancelTimer?.()
    const hiderId = pair.hider
    const guesserId = other(pair, hiderId)
    const choices = pair.choices
    pair.choices = null

    // Anyone who didn't choose in time gets a random choice
    const timedOut = []
    if (choices.hidden == null) {
        choices.hidden = randomInt(1, pair.marbles[hiderId])
        timedOut.push(hiderId)
    }
    if (choices.bet == null) {
        choices.bet = randomInt(1, pair.marbles[guesserId])
        choices.odd = Math.random() < 0.5
        timedOut.push(guesserId)
    }

    const result = resolveTurn(choices, pair.marbles[hiderId], pair.marbles[guesserId])
    pair.marbles = { [hiderId]: result.hider, [guesserId]: result.guesser }

    ctx.emit('marbles-result', {
        pairId: pair.id,
        hiderId,
        guesserId,
        hidden: choices.hidden,
        bet: choices.bet,
        odd: choices.odd,
        correct: result.correct,
        transfer: result.transfer,
        marbles: pair.marbles,
        timedOut
    })

    if (result.hider === 0) {
        endPair(round, ctx, pair, guesserId, 'marbles')
    } else if (result.guesser === 0) {
        endPair(round, ctx, pair, hiderId, 'marbles')
    } else {
        pair.hider = guesserId
        ctx.later(() => startTurn(round, ctx, pair), RULES.resultMs)
    }
}

function endPair(round, ctx, pair, winnerId, reason) {
    if (pair.over) return
    pair.over = true
    pair.cancelTimer?.()
    pair.choices = null

    const loserId = other(pair, winnerId)
    ctx.emit('marbles-pair-over', { pairId: pair.id, winnerId, loserId, reason })
    const loser = ctx.room.players.get(loserId)
    if (loser) ctx.eliminate(loser, reason === 'time' ? 'timeout' : 'marbles')

    if (round.state.pairs.every(p => p.over)) {
        // Let the last result show before moving on
        ctx.later(() => ctx.finish(), RULES.resultMs)
    }
}

// Out of time: in each unfinished pair, whoever has fewer marbles loses
function timeOut(round, ctx) {
    round.state.pairs.filter(p => !p.over).forEach(pair => {
        const [a, b] = pair.players
        const diff = pair.marbles[a] - pair.marbles[b]
        const winner = diff > 0 ? a : diff < 0 ? b : pair.players[Math.floor(Math.random() * 2)]
        endPair(round, ctx, pair, winner, 'time')
    })
}
