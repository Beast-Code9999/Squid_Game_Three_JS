import express from 'express'
import http from 'node:http'
import { Server } from 'socket.io'
import cors from 'cors'
import { PLAYER_START_Z, startX, freeSlot } from '../shared/config.js'
import { cleanPlayerName } from '../shared/names.js'
import { parseRoundOrder } from '../shared/rounds.js'
import { ROUND_EVENTS, startMatch, dispatch, playerLeft, stopMatch } from '../shared/match/match.js'

const app = express()
app.use(cors())

const server = http.createServer(app)
const io = new Server(server, {
  cors: {
    origin: ["http://localhost:5173", "https://stirring-semolina-c2bcc33.netlify.app", "*"],
    methods: ["GET", "POST"],
    credentials: true
  }
})

app.get('/', (req, res) => {
  res.send('Squid Game Server Running!')
})

const PORT = process.env.PORT || 3000

// Game state
const rooms = new Map()
const ROOM_SIZE = 20
const MIN_PLAYERS = 2

// The rounds every match plays. ROUNDS=candy,tug (for example) picks others for testing.
const ROUND_ORDER = parseRoundOrder(process.env.ROUNDS)

io.on('connection', (socket) => {
  console.log('Player connected:', socket.id)

  socket.on('join-game', (data) => {
    // One room per connection
    if (socket.roomId) return

    const roomId = findAvailableRoom() || createRoom()
    const room = rooms.get(roomId)

    socket.join(roomId)
    const slot = freeSlot(room.players.values())
    const player = {
      id: socket.id,
      name: cleanPlayerName(data && data.name) || `Player ${socket.id.slice(0, 4)}`,
      slot,
      position: { x: startX(slot), y: 0, z: PLAYER_START_Z },
      rotation: { x: 0, y: 0, z: 0 },
      lastMoveTime: 0,
      watchAnchor: null,
      eliminated: false,
      ready: false
    }
    room.players.set(socket.id, player)
    socket.roomId = roomId

    socket.emit('joined-room', {
      roomId,
      playerId: socket.id,
      players: Array.from(room.players.values()).map(publicPlayer)
    })
    socket.to(roomId).emit('player-joined', publicPlayer(player))

    emitLobbyUpdate(roomId)
    console.log(`Player ${socket.id} joined room ${roomId}`)
  })

  socket.on('player-ready', () => setReady(socket, true))
  socket.on('player-not-ready', () => setReady(socket, false))

  // Everything during a match goes to the round being played
  ROUND_EVENTS.forEach(event => {
    socket.on(event, (data) => {
      const room = rooms.get(socket.roomId)
      const player = room && room.players.get(socket.id)
      if (player) dispatch(room, event, player, data)
    })
  })

  socket.on('disconnect', () => {
    console.log('Player disconnected:', socket.id)

    const room = rooms.get(socket.roomId)
    if (!room) return

    const player = room.players.get(socket.id)
    room.players.delete(socket.id)
    socket.to(room.id).emit('player-left', { id: socket.id })

    if (room.players.size === 0) {
      stopMatch(room)
      rooms.delete(room.id)
      return
    }

    if (room.phase === 'countdown' && room.players.size < MIN_PLAYERS) {
      // Not enough players left to start: back to the lobby
      clearInterval(room.countdownTimer)
      room.phase = 'lobby'
    }

    if (room.phase === 'lobby') {
      // Leaving can make everyone left ready
      emitLobbyUpdate(room.id)
      checkReadyToStart(room.id)
    } else if (player) {
      playerLeft(io, room, player)
    }
  })
})

// What other clients may know about a player
function publicPlayer(player) {
  return { id: player.id, name: player.name, position: player.position, eliminated: player.eliminated }
}

function setReady(socket, ready) {
  const room = rooms.get(socket.roomId)
  if (!room || room.phase !== 'lobby') return

  const player = room.players.get(socket.id)
  if (!player) return

  player.ready = ready
  emitLobbyUpdate(room.id)
  if (ready) checkReadyToStart(room.id)
}

function findAvailableRoom() {
  for (const [id, room] of rooms) {
    if (room.players.size < ROOM_SIZE && room.phase === 'lobby') {
      return id
    }
  }
  return null
}

function createRoom() {
  const roomId = `room-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  rooms.set(roomId, {
    id: roomId,
    players: new Map(),
    // lobby -> countdown -> (intro -> playing -> break)... -> over
    phase: 'lobby',
    order: ROUND_ORDER,
    round: null,
    countdownTimer: null,
    breakTimer: null
  })
  return roomId
}

// Who is in the lobby and who is ready
function emitLobbyUpdate(roomId) {
  const room = rooms.get(roomId)
  if (!room || room.phase !== 'lobby') return

  io.to(roomId).emit('lobby-update', {
    players: Array.from(room.players.values()).map(p => ({ id: p.id, name: p.name, ready: p.ready })),
    minPlayers: MIN_PLAYERS,
    rounds: room.order
  })
}

function checkReadyToStart(roomId) {
  const room = rooms.get(roomId)
  if (!room || room.phase !== 'lobby') return

  const allReady = Array.from(room.players.values()).every(p => p.ready)
  if (allReady && room.players.size >= MIN_PLAYERS) {
    startCountdown(room)
  }
}

function startCountdown(room) {
  room.phase = 'countdown'
  let count = 3

  room.countdownTimer = setInterval(() => {
    if (!rooms.has(room.id)) {
      clearInterval(room.countdownTimer)
      return
    }
    io.to(room.id).emit('countdown', { count })

    if (count === 0) {
      clearInterval(room.countdownTimer)
      room.players.forEach(player => { player.ready = false })
      startMatch(io, room)
    }
    count--
  }, 1000)
}

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`)
  console.log(`Rounds: ${ROUND_ORDER.join(', ')}`)
})
