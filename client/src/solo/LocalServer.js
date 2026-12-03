// client/src/solo/LocalServer.js
// Single player: the game server's lobby and match, run in the browser, with
// bots in the other seats. It looks like a Socket.IO socket to the
// NetworkManager (on / emit), so every level works the same as online.
import { ROUND_ORDER } from '@shared/rounds.js'
import { PLAYER_START_Z, startX } from '@shared/config.js'
import { shuffle } from '@shared/random.js'
import { ROUND_EVENTS, startMatch, dispatch } from '@shared/match/match.js'
import { createBot } from './bots.js'

const BOT_NAMES = [
    'Mina', 'Jun', 'Sora', 'Kai', 'Lena', 'Omar', 'Priya', 'Tomas',
    'Yuki', 'Ade', 'Nora', 'Felix', 'Iris', 'Malik', 'Rosa', 'Theo'
]

const LOCAL_ID = 'you'

/** A socket-like connection to a match against botCount bots */
export function createLocalSocket({ botCount }) {
    const handlers = new Map() // event -> Set of the NetworkManager's handlers
    const bots = new Map()     // id -> bot
    const room = {
        id: 'solo',
        players: new Map(),
        phase: 'lobby',
        order: ROUND_ORDER,
        round: null,
        breakTimer: null
    }

    // Like the network, everything arrives a moment later, never mid-call
    const copy = (data) => (data === undefined ? undefined : structuredClone(data))
    const deliver = (playerId, event, data) => {
        const message = copy(data)
        setTimeout(() => {
            if (playerId === LOCAL_ID) handlers.get(event)?.forEach(handler => handler(message))
            else bots.get(playerId)?.receive(event, message)
        }, 0)
    }

    // The part of Socket.IO's server the match code uses
    const emitter = (target, except) => ({
        emit(event, data) {
            if (target === room.id) {
                room.players.forEach((_, id) => { if (id !== except) deliver(id, event, data) })
            } else if (target !== except) {
                deliver(target, event, data)
            }
        },
        except: (id) => emitter(target, id)
    })
    const io = { to: (target) => emitter(target, null) }

    function addPlayer(id, name, ready) {
        const slot = room.players.size
        room.players.set(id, {
            id,
            name,
            slot,
            position: { x: startX(slot), y: 0, z: PLAYER_START_Z },
            rotation: { x: 0, y: 0, z: 0 },
            lastMoveTime: 0,
            watchAnchor: null,
            eliminated: false,
            ready
        })
    }

    function lobbyUpdate() {
        io.to(room.id).emit('lobby-update', {
            players: [...room.players.values()].map(p => ({ id: p.id, name: p.name, ready: p.ready })),
            minPlayers: 2,
            rounds: room.order
        })
    }

    function startCountdown() {
        room.phase = 'countdown'
        let count = 3
        const timer = setInterval(() => {
            io.to(room.id).emit('countdown', { count })
            if (count === 0) {
                clearInterval(timer)
                room.players.forEach(p => { p.ready = false })
                startMatch(io, room)
            }
            count--
        }, 1000)
    }

    // A message from a player (the local one or a bot) to the "server"
    function receive(playerId, event, data) {
        setTimeout(() => {
            if (event === 'join-game') {
                join(data)
                return
            }
            const player = room.players.get(playerId)
            if (!player) return

            if (event === 'player-ready' || event === 'player-not-ready') {
                if (room.phase !== 'lobby') return
                player.ready = event === 'player-ready'
                lobbyUpdate()
                if ([...room.players.values()].every(p => p.ready)) startCountdown()
            } else if (ROUND_EVENTS.includes(event)) {
                dispatch(room, event, player, data && typeof data === 'object' ? data : {})
            }
        }, 0)
    }

    function join({ name }) {
        if (room.players.has(LOCAL_ID)) return
        addPlayer(LOCAL_ID, name || 'You', false)

        // The bots are already waiting, ready to go
        shuffle(BOT_NAMES).slice(0, botCount).forEach((botName, i) => {
            const id = `bot-${i + 1}`
            addPlayer(id, botName, true)
            bots.set(id, createBot({
                id,
                startX: room.players.get(id).position.x,
                send: (event, data) => receive(id, event, data)
            }))
        })

        deliver(LOCAL_ID, 'joined-room', {
            roomId: room.id,
            playerId: LOCAL_ID,
            players: [...room.players.values()].map(p => ({ id: p.id, name: p.name, position: p.position, eliminated: false }))
        })
        lobbyUpdate()
    }

    return {
        id: LOCAL_ID,
        on(event, handler) {
            if (!handlers.has(event)) handlers.set(event, new Set())
            handlers.get(event).add(handler)
        },
        emit: (event, data) => receive(LOCAL_ID, event, data)
    }
}
