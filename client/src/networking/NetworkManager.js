// client/src/networking/NetworkManager.js
import { io } from 'socket.io-client'
import { SOCKET_URL } from '../config/env.js'

// Server events passed straight through to listeners, with the server's data
const FORWARDED_EVENTS = [
  // Lobby and Red Light Green Light
  'player-ready-update',
  'countdown',
  'game-start',
  'wait-for-players',
  'rlgl-completion-update',
  'all-players-ready-tug',
  'game-over',
  // Tug of War
  'tug-race-start',
  'race-progress',
  'player-finished-typing',
  'tug-race-end',
  'tug-ready-update',
  'tug-typing-start'
]

/**
 * Connection to the game server.
 *
 * Listen with on(event, handler), which returns a function that removes the
 * listener. Besides the server events above, it emits 'local-eliminated'
 * when the server eliminates this player.
 */
class NetworkManager {
  constructor() {
    this.socket = null
    this.connected = false
    this.roomId = null
    this.playerId = null
    this.players = new Map()   // other players, by id
    this.listeners = new Map() // event -> Set of handlers
  }

  on(event, handler) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set())
    }
    this.listeners.get(event).add(handler)
    return () => this.listeners.get(event).delete(handler)
  }

  emit(event, data) {
    const handlers = this.listeners.get(event)
    if (!handlers) return
    // Copy so a handler can unsubscribe while we loop
    ;[...handlers].forEach(handler => handler(data))
  }

  connect() {
    this.socket = io(SOCKET_URL)

    this.socket.on('connect', () => {
      console.log('Connected to server')
      this.connected = true
      this.socket.emit('join-game', { name: `Player${Math.floor(Math.random() * 1000)}` })
    })

    this.socket.on('disconnect', () => {
      console.log('Disconnected from server')
      this.connected = false
    })

    this.socket.on('joined-room', (data) => {
      this.roomId = data.roomId
      this.playerId = data.playerId
      console.log(`Joined room ${this.roomId}`)

      data.players.forEach(player => {
        if (player.id !== this.playerId) {
          this.players.set(player.id, player)
        }
      })
    })

    this.socket.on('player-joined', (player) => {
      this.players.set(player.id, player)
    })

    this.socket.on('player-left', (data) => {
      this.players.delete(data.id)
    })

    this.socket.on('player-moved', (data) => {
      const player = this.players.get(data.id)
      if (player) {
        player.position = data.position
        player.rotation = data.rotation
      }
    })

    this.socket.on('player-eliminated', (data) => {
      // The server can eliminate us too (moved during red light, time ran out)
      if (data.id === this.playerId) {
        this.emit('local-eliminated', data)
        return
      }
      const player = this.players.get(data.id)
      if (player) {
        player.eliminated = true
      }
    })

    FORWARDED_EVENTS.forEach(event => {
      this.socket.on(event, data => this.emit(event, data))
    })
  }

  send(event, data) {
    if (!this.connected) return
    this.socket.emit(event, data)
  }

  // ========== LOBBY / RLGL ==========

  sendReady() { this.send('player-ready') }
  sendNotReady() { this.send('player-not-ready') }
  sendPosition(position, rotation) { this.send('player-move', { position, rotation }) }
  sendEliminated() { this.send('player-eliminated') }
  sendLevelComplete(level) { this.send('level-complete', { level }) }

  // ========== TUG OF WAR ==========

  sendTugReady() { this.send('tug-ready') }
  sendTugNotReady() { this.send('tug-not-ready') }

  sendTypingProgress(wordIndex, percentage, wpm) {
    this.send('typing-progress', { wordIndex, percentage, wpm: wpm || 0 })
  }

  sendTypingComplete(time, wpm) {
    this.send('typing-complete', { time, wpm })
  }
}

export { NetworkManager }
