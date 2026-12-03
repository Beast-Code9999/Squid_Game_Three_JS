const express = require('express')
const http = require('http')
const { Server } = require('socket.io')
const cors = require('cors')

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

// Keep in sync with GameConfig.rlgl.durationSeconds in client/src/config/gameConfig.js
// (can be overridden with an env var for testing)
const RLGL_DURATION_MS = Number(process.env.RLGL_DURATION_MS) || 45000
// Extra time before the server times players out itself, to allow for
// network lag and client clock drift
const RLGL_TIMEOUT_GRACE_MS = 3000

io.on('connection', (socket) => {
  console.log('Player connected:', socket.id)

  socket.on('join-game', (data) => {
    let roomId = findAvailableRoom()
    if (!roomId) {
      roomId = createRoom()
    }

    socket.join(roomId)
    const room = rooms.get(roomId)
    room.players.set(socket.id, {
      id: socket.id,
      name: data.name || `Player ${socket.id.slice(0, 4)}`,
      position: { x: 0, y: 0, z: 145 },
      rotation: { x: 0, y: 0, z: 0 },
      eliminated: false,
      ready: false,
      completedRLGL: false,
      tugReady: false
    })

    socket.roomId = roomId

    socket.emit('joined-room', {
      roomId,
      playerId: socket.id,
      players: Array.from(room.players.values())
    })

    socket.to(roomId).emit('player-joined', {
      id: socket.id,
      name: room.players.get(socket.id).name,
      position: room.players.get(socket.id).position
    })

    console.log(`Player ${socket.id} joined room ${roomId}`)
  })

  socket.on('player-ready', () => {
    if (!socket.roomId) return

    const room = rooms.get(socket.roomId)
    if (!room || room.gameStarted) return

    const player = room.players.get(socket.id)
    if (!player) return

    player.ready = true
    emitReadyUpdate(socket.roomId, socket.id, true)
    checkReadyToStart(socket.roomId)
  })

  socket.on('player-not-ready', () => {
    if (!socket.roomId) return

    const room = rooms.get(socket.roomId)
    if (!room || room.gameStarted) return

    const player = room.players.get(socket.id)
    if (!player) return

    player.ready = false
    emitReadyUpdate(socket.roomId, socket.id, false)
  })

  socket.on('player-move', (data) => {
    if (!socket.roomId) return

    const room = rooms.get(socket.roomId)
    if (!room) return

    const player = room.players.get(socket.id)
    if (!player) return

    player.position = data.position
    player.rotation = data.rotation

    socket.to(socket.roomId).emit('player-moved', {
      id: socket.id,
      position: data.position,
      rotation: data.rotation
    })
  })

  socket.on('player-eliminated', () => {
    if (!socket.roomId) return

    const room = rooms.get(socket.roomId)
    if (!room) return

    const player = room.players.get(socket.id)
    if (!player || player.eliminated || player.completedRLGL) return

    player.eliminated = true

    socket.to(socket.roomId).emit('player-eliminated', {
      id: socket.id
    })

    checkRLGLCompletion(socket.roomId)
  })

  socket.on('game-state', (state) => {
    if (!socket.roomId) return
    socket.to(socket.roomId).emit('game-state-update', state)
  })

  // ============= TUG OF WAR EVENTS =============

  socket.on('level-complete', (data) => {
    if (!socket.roomId) return

    const room = rooms.get(socket.roomId)
    if (!room) return

    const player = room.players.get(socket.id)
    if (!player || player.eliminated) return

    if (data.level === 'rlgl') {
      console.log(`Player ${socket.id} completed RLGL`)
      player.completedRLGL = true

      const alive = getAlivePlayers(room)
      socket.emit('wait-for-players', {
        completed: alive.filter(p => p.completedRLGL).length,
        total: alive.length
      })

      checkRLGLCompletion(socket.roomId)
    }
  })

  socket.on('typing-progress', (data) => {
    if (!socket.roomId) return

    const room = rooms.get(socket.roomId)
    if (!room || !room.tugOfWarRace) return

    room.tugOfWarRace.playerProgress.set(socket.id, {
      wordIndex: data.wordIndex,
      percentage: data.percentage,
      wpm: data.wpm || 0
    })

    socket.to(socket.roomId).emit('race-progress', {
      playerId: socket.id,
      wordIndex: data.wordIndex,
      percentage: data.percentage
    })
  })

  socket.on('typing-complete', (data) => {
    if (!socket.roomId) return

    const room = rooms.get(socket.roomId)
    if (!room || !room.tugOfWarRace) return

    const race = room.tugOfWarRace
    const player = room.players.get(socket.id)

    if (race.completions.some(c => c.playerId === socket.id)) return

    const completion = {
      playerId: socket.id,
      name: player ? player.name : 'Unknown',
      time: data.time,
      wpm: data.wpm,
      finishTime: Date.now(),
      place: race.completions.length + 1
    }

    race.completions.push(completion)

    console.log(`${completion.name} finished in place ${completion.place}`)

    io.to(socket.roomId).emit('player-finished-typing', completion)

    if (race.completions.length === 1) {
      console.log(`${completion.name} WON the race!`)
      setTimeout(() => {
        endTugOfWarRace(socket.roomId)
      }, 5000)
    }
  })

  socket.on('tug-ready', () => {
    if (!socket.roomId) return

    const room = rooms.get(socket.roomId)
    if (!room || !room.tugOfWarRace) return

    const player = room.players.get(socket.id)
    if (!player) return

    player.tugReady = true
    checkTugReady(socket.roomId)
  })

  socket.on('tug-not-ready', () => {
    if (!socket.roomId) return

    const room = rooms.get(socket.roomId)
    if (!room) return

    const player = room.players.get(socket.id)
    if (!player) return

    player.tugReady = false
    checkTugReady(socket.roomId)
  })

  socket.on('disconnect', () => {
    console.log('Player disconnected:', socket.id)

    const roomId = socket.roomId
    if (!roomId) return

    const room = rooms.get(roomId)
    if (!room) return

    room.players.delete(socket.id)

    socket.to(roomId).emit('player-left', {
      id: socket.id
    })

    if (room.players.size === 0) {
      clearTimeout(room.rlglTimeout)
      rooms.delete(roomId)
      return
    }

    // A player leaving can complete whichever step the room was waiting on
    if (!room.gameStarted) {
      emitReadyUpdate(roomId, socket.id, false)
      checkReadyToStart(roomId)
    } else if (!room.tugOfWarStarted) {
      checkRLGLCompletion(roomId)
    } else {
      const alive = getAlivePlayers(room)
      if (alive.length <= 1) {
        endGame(roomId, alive[0] || null)
      } else {
        checkTugReady(roomId)
      }
    }
  })
})

function findAvailableRoom() {
  for (const [id, room] of rooms) {
    if (room.players.size < ROOM_SIZE && !room.gameStarted && !room.gameStarting) {
      return id
    }
  }
  return null
}

function createRoom() {
  const roomId = `room-${Date.now()}`
  rooms.set(roomId, {
    id: roomId,
    players: new Map(),
    gameStarted: false,
    gameStarting: false,
    gameOver: false,
    gameState: 'waiting',
    rlglTimeout: null,
    tugOfWarStarted: false,
    tugOfWarRace: null
  })
  return roomId
}

function getAlivePlayers(room) {
  return Array.from(room.players.values()).filter(p => !p.eliminated)
}

function emitReadyUpdate(roomId, playerId, ready) {
  const room = rooms.get(roomId)
  if (!room) return

  io.to(roomId).emit('player-ready-update', {
    id: playerId,
    ready,
    totalReady: Array.from(room.players.values()).filter(p => p.ready).length,
    totalPlayers: room.players.size
  })
}

function checkReadyToStart(roomId) {
  const room = rooms.get(roomId)
  if (!room || room.gameStarted || room.gameStarting) return

  const allReady = Array.from(room.players.values()).every(p => p.ready)
  if (allReady && room.players.size >= 2) {
    startCountdown(roomId)
  }
}

function startCountdown(roomId) {
  const room = rooms.get(roomId)
  if (!room) return

  room.gameStarting = true

  let count = 3

  const countdownInterval = setInterval(() => {
    io.to(roomId).emit('countdown', { count })

    if (count === 0) {
      clearInterval(countdownInterval)

      room.gameStarted = true
      room.gameStartTime = Date.now()

      io.to(roomId).emit('game-start', {
        startTime: room.gameStartTime
      })

      room.players.forEach(player => {
        player.ready = false
      })

      room.gameStarting = false

      // Backstop in case a client never reports its own timeout
      // (closed laptop lid, frozen tab, clock drift, tampering)
      room.rlglTimeout = setTimeout(() => {
        timeOutRLGL(roomId)
      }, RLGL_DURATION_MS + RLGL_TIMEOUT_GRACE_MS)
    }

    count--
  }, 1000)
}

// Eliminate every player still on the field when the RLGL timer runs out
function timeOutRLGL(roomId) {
  const room = rooms.get(roomId)
  if (!room || room.tugOfWarStarted || room.gameOver) return

  getAlivePlayers(room)
    .filter(p => !p.completedRLGL)
    .forEach(p => {
      p.eliminated = true
      // Sent to the whole room, including the player themselves
      io.to(roomId).emit('player-eliminated', { id: p.id })
    })

  checkRLGLCompletion(roomId)
}

// Called whenever a player finishes, is eliminated or leaves during RLGL.
// Once every remaining player has finished, decide what happens next.
function checkRLGLCompletion(roomId) {
  const room = rooms.get(roomId)
  if (!room || !room.gameStarted || room.tugOfWarStarted || room.gameOver) return

  const alive = getAlivePlayers(room)
  const completed = alive.filter(p => p.completedRLGL)

  console.log(`${completed.length}/${alive.length} players completed RLGL`)

  io.to(roomId).emit('rlgl-completion-update', {
    completed: completed.length,
    total: alive.length
  })

  // Still waiting on someone who is on the field
  if (completed.length < alive.length) return

  clearTimeout(room.rlglTimeout)

  if (alive.length <= 1) {
    // Nobody left to play Tug of War against
    endGame(roomId, alive[0] || null)
    return
  }

  console.log('All players finished RLGL! Starting Tug of War...')
  room.tugOfWarStarted = true

  setTimeout(() => {
    if (room.gameOver) return
    io.to(roomId).emit('all-players-ready-tug')

    setTimeout(() => {
      if (room.gameOver) return
      startTugOfWarRace(roomId)
    }, 3000)
  }, 2000)
}

function checkTugReady(roomId) {
  const room = rooms.get(roomId)
  if (!room || !room.tugOfWarRace || room.gameOver) return

  const race = room.tugOfWarRace
  const alive = getAlivePlayers(room)
  const ready = alive.filter(p => p.tugReady)

  console.log(`${ready.length}/${alive.length} players ready for Tug of War`)

  io.to(roomId).emit('tug-ready-update', {
    ready: ready.length,
    total: alive.length
  })

  if (!race.typingStarted && alive.length > 0 && ready.length >= alive.length) {
    race.typingStarted = true
    io.to(roomId).emit('tug-typing-start')
  }
}

// Ends the match early. winner is a player object, or null if nobody survived.
function endGame(roomId, winner) {
  const room = rooms.get(roomId)
  if (!room || room.gameOver) return

  room.gameOver = true
  clearTimeout(room.rlglTimeout)
  room.tugOfWarRace = null

  console.log(`Game over in room ${roomId}. Winner: ${winner ? winner.name : 'nobody'}`)

  io.to(roomId).emit('game-over', {
    winner: winner ? { id: winner.id, name: winner.name } : null,
    eliminatedCount: Array.from(room.players.values()).filter(p => p.eliminated).length
  })
}

function startTugOfWarRace(roomId) {
  const room = rooms.get(roomId)
  if (!room) return

  const paragraphIndex = Math.floor(Math.random() * 10)

  console.log(`Starting Tug of War race in room ${roomId} with paragraph ${paragraphIndex}`)

  room.players.forEach(player => {
    player.tugReady = false
  })

  room.tugOfWarRace = {
    active: true,
    startTime: Date.now(),
    paragraphIndex: paragraphIndex,
    playerProgress: new Map(),
    completions: [],
    typingStarted: false
  }

  io.to(roomId).emit('tug-race-start', {
    paragraphIndex: paragraphIndex,
    startTime: room.tugOfWarRace.startTime
  })
}

function endTugOfWarRace(roomId) {
  const room = rooms.get(roomId)
  if (!room || !room.tugOfWarRace || room.gameOver) return

  const race = room.tugOfWarRace
  race.active = false

  if (race.completions.length === 0) {
    console.log('Race ended with no completions')
    return
  }

  const winner = race.completions[0]

  console.log(`Race ended. Winner: ${winner.name}`)

  room.players.forEach((player, id) => {
    if (id !== winner.playerId) {
      player.eliminated = true
    }
  })

  io.to(roomId).emit('tug-race-end', {
    winner: winner,
    results: race.completions,
    eliminatedCount: room.players.size - 1
  })

  room.gameOver = true
  room.tugOfWarRace = null
  room.tugOfWarStarted = false
}

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`)
})
