// client/src/networking/NetworkManager.js
import { io } from 'socket.io-client'
import { SOCKET_URL } from '../config/env.js'
import { createLocalSocket } from '../solo/LocalServer.js'

// Server events passed straight through to listeners, with the server's data
const FORWARDED_EVENTS = [
  // Lobby and Red Light Green Light
  'lobby-update',
  'countdown',
  'game-start',
  'wait-for-players',
  'rlgl-completion-update',
  // Any round
  'round-intro',
  'game-over',
  // Candy carving
  'candy-start',
  'candy-progress',
  // Marbles
  'marbles-start',
  'marbles-turn',
  'marbles-chosen',
  'marbles-result',
  'marbles-pair-over',
  // Stepping stones
  'stones-start',
  'stones-turn',
  'stones-result',
  'stones-crossed',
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
 * listener. Besides the server events above, it emits:
 *   'local-eliminated'   the server eliminated this player
 *   'player-left'        { id } another player disconnected
 *   'connection-change'  { status: 'connecting' | 'connected' | 'disconnected' }
 *
 * connect() opens the connection straight away (the free server can take a
 * while to wake up); join(name) enters a room once the player presses Play.
 * startSolo(name, bots) instead plays offline against bots, through a local
 * stand-in for the server.
 */
class NetworkManager {
  constructor() {
    this.socket = null
    this.connected = false
    this.roomId = null
    this.playerId = null
    this.players = new Map()   // other players, by id
    this.listeners = new Map() // event -> Set of handlers
    this.status = 'connecting'
    this.playerName = null     // set by join()
    this.inMatch = false       // a match has started; rejoining can't resume it
    this.eliminated = false    // this player is out of the match
    this.solo = false          // playing offline against bots
    this.startPosition = null  // where this player stands on the start line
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
    this.attach(io(SOCKET_URL))
  }

  /** Plays offline: drops the server connection and joins a match against bots */
  startSolo(name, botCount) {
    if (this.socket) {
      this.socket.removeAllListeners()
      this.socket.disconnect()
    }
    this.solo = true
    this.attach(createLocalSocket({ botCount }))
    this.connected = true
    this.status = 'connected'
    this.join(name)
  }

  // Wires up a Socket.IO socket, or the local stand-in for single player
  attach(socket) {
    this.socket = socket

    this.socket.on('connect', () => {
      this.connected = true
      this.setStatus('connected')
      // The server forgets us when the connection drops. In the lobby we can
      // just join again; mid-match we can't, and the game says so instead.
      if (this.playerName && !this.inMatch) {
        this.socket.emit('join-game', { name: this.playerName })
      }
    })

    this.socket.on('disconnect', () => {
      this.connected = false
      this.setStatus('disconnected')
    })

    this.socket.on('connect_error', () => {
      if (this.status !== 'disconnected') this.setStatus('connecting')
    })

    this.socket.on('game-start', () => {
      this.inMatch = true
    })

    this.socket.on('round-intro', (data) => {
      this.inMatch = true
      // Bring everyone's state in line with the server's list of who is still in
      const alive = new Set(data.alive.map(p => p.id))
      this.eliminated = !alive.has(this.playerId)
      this.players.forEach((player, id) => {
        player.eliminated = !alive.has(id)
      })
    })

    this.socket.on('joined-room', (data) => {
      this.roomId = data.roomId
      this.playerId = data.playerId
      this.players.clear()

      data.players.forEach(player => {
        if (player.id === this.playerId) {
          this.startPosition = player.position
        } else {
          this.players.set(player.id, player)
        }
      })
    })

    this.socket.on('player-joined', (player) => {
      this.players.set(player.id, player)
    })

    this.socket.on('player-left', (data) => {
      this.players.delete(data.id)
      this.emit('player-left', data)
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
        this.eliminated = true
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

  setStatus(status) {
    this.status = status
    this.emit('connection-change', { status })
  }

  join(name) {
    this.playerName = name
    if (this.connected) {
      this.socket.emit('join-game', { name })
    }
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

  // ========== OTHER ROUNDS ==========

  /** samples: [[x, y, t, down], ...] */
  sendCandyTrace(samples) { this.send('candy-trace', { samples }) }
  sendMarblesHide(count) { this.send('marbles-hide', { count }) }
  sendMarblesGuess(bet, odd) { this.send('marbles-guess', { bet, odd }) }
  sendStonesJump(side) { this.send('stones-jump', { side }) }

  /** Name of a player by id, 'You' for this player */
  nameOf(id) {
    if (id === this.playerId) return 'You'
    return this.players.get(id)?.name || 'Someone'
  }
}

export { NetworkManager }
