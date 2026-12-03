// client/src/levels/RLGLLevel.js
// Red Light Green Light, including the way in: main menu, instructions,
// lobby and countdown
import * as THREE from 'three'
import { Level } from './Level.js'
import { setupRLGLScene } from '../core/scene.js'
import { keys, setLookTarget, getMovementVector, applyHeadBob } from '../core/controls.js'
import { GameConfig, FINISH_Z, PLAYER_START_Z } from '../config/gameConfig.js'
import {
    gameState,
    startGame,
    updateMatch,
    resetGame,
    eliminateLocalPlayer,
    checkMovement,
    checkWinCondition,
    checkTimeout,
    updateDoll
} from '../game/gameState.js'
import { Player } from '../game/player.js'
import { Playground } from '../game/playground.js'
import { Walls } from '../game/walls.js'
import { checkBoundaries } from '../game/boundaries.js'
import { DollModel } from '../game/DollModel.js'
import { TimerDisplay, updateTimerDisplay } from '../game/timer.js'
import { Bot, updateBot, seedBots, fadeOut } from '../game/bot.js'
import { MultiplayerPlayer, animateMultiplayerPlayer } from '../game/MultiplayerPlayer.js'
import { showMainMenu } from '../ui/MainMenu.js'
import { createLobbyPanel } from '../ui/LobbyPanel.js'
import { createRLGLHud } from '../ui/RLGLHud.js'
import { createTouchControls, isTouchScreen } from '../ui/TouchControls.js'
import { createRLGLInstructions } from '../ui/InstructionsUI.js'
import { createRLGLDefeatedUI, createRLGLVictoryUI, removeRLGLEndGameUI } from '../ui/RLGLEndGameUI.js'
import { showWaitingOverlay, updateWaitingOverlay, hideWaitingOverlay } from '../ui/WaitingOverlay.js'

const BOT_COUNT = 15

// Only send our position when it has moved at least this far
const POSITION_SEND_THRESHOLD = 0.1

// How quickly other players' meshes catch up with their reported position
const REMOTE_PLAYER_SMOOTHING = 0.1

// Other players closer than this to their reported position count as standing still
const REMOTE_MOVING_DISTANCE = 0.05

const targetPosition = new THREE.Vector3()

export class RLGLLevel extends Level {
    enter() {
        const { camera } = this.game

        setupRLGLScene()
        resetGame()

        this.walls = this.add(Walls())
        this.add(Playground())

        this.player = this.add(Player())
        this.player.position.set(0, 0, PLAYER_START_Z)

        // First-person camera at eye height
        this.cameraRig = new THREE.Object3D()
        this.cameraRig.position.set(0, 1.6, 0)
        this.player.add(this.cameraRig)
        this.cameraRig.add(camera)
        camera.position.set(0, 0, 0)
        camera.rotation.set(0, 0, 0)
        setLookTarget(camera, this.player)

        this.doll = this.add(new THREE.Group())
        this.doll.position.set(0, 0, -GameConfig.field.depth * GameConfig.doll.zRatio - 40)
        this.doll.rotation.y = Math.PI
        DollModel((loadedDoll) => {
            const model = loadedDoll.userData.model
            this.doll.add(model)
            this.doll.userData.model = model
        })

        this.timer = this.add(TimerDisplay())
        this.timer.position.set(0, 10, -GameConfig.field.depth * GameConfig.timer.zRatio - 65)

        this.bots = []
        for (let i = 0; i < BOT_COUNT; i++) {
            this.bots.push(this.add(Bot(`Bot ${i + 1}`, 1 + Math.random() * 0.5)))
        }

        this.remotePlayers = new Map() // player id -> mesh
        this.hud = null
        this.touch = null
        this.lastSentPosition = { x: Infinity, y: Infinity, z: Infinity }

        this.setUpLobby()
        this.listenToServer()
    }

    // ========== MENU AND LOBBY ==========

    async setUpLobby() {
        const { network } = this.game
        this.lobby = null
        this.lastLobbyUpdate = null

        const { name, mode, bots } = await showMainMenu(network)
        if (!this.active) return
        if (mode === 'solo') {
            network.startSolo(name, bots)
        } else {
            network.join(name)
        }

        await createRLGLInstructions()
        if (!this.active) return

        this.lobby = createLobbyPanel({
            onReadyChange: (ready) => (ready ? network.sendReady() : network.sendNotReady())
        })
        // The lobby list may have arrived while the instructions were open
        if (this.lastLobbyUpdate) {
            this.lobby.update(this.lastLobbyUpdate, network.playerId)
        }
    }

    // Our own place on the start line, given by the server when we join
    moveToStart() {
        const start = this.game.network.startPosition
        if (start && gameState.status === 'waiting') {
            this.player.position.set(start.x, 0, PLAYER_START_Z)
        }
    }

    // ========== SERVER EVENTS ==========

    listenToServer() {
        this.listen('lobby-update', (data) => {
            this.lastLobbyUpdate = data
            this.moveToStart()
            if (this.lobby) this.lobby.update(data, this.game.network.playerId)
        })

        this.listen('countdown', (data) => {
            if (this.lobby) this.lobby.showCountdown(data.count)
        })

        this.listen('game-start', (data) => {
            // Leave the countdown's "GO!" on screen briefly
            this.later(() => this.removeLobby(), 600)
            this.hud = createRLGLHud()
            if (isTouchScreen()) this.touch = createTouchControls(this.game.renderer.domElement)
            // The seed gives every player the same red/green light timeline
            // and the same crowd of bots
            seedBots(this.bots, data.seed)
            this.moveToStart()
            startGame(data.seed)
        })

        // The server eliminated us: it saw us move during red light, or time ran out
        this.listen('local-eliminated', (data) => {
            if (!eliminateLocalPlayer()) return
            createRLGLDefeatedUI(data.reason === 'moved' ? 'You moved during red light!' : "Time's up!")
        })

        this.listen('wait-for-players', (data) => showWaitingOverlay(data.completed, data.total))
        this.listen('rlgl-completion-update', (data) => updateWaitingOverlay(data.completed, data.total))
    }

    // The match is over: clear this round's popups for the result screen
    handleGameOver() {
        hideWaitingOverlay()
        removeRLGLEndGameUI()
        return false
    }

    // ========== EVERY FRAME ==========

    update(deltaTime, now) {
        updateMatch(now)
        updateDoll(this.doll)
        this.bots.forEach(bot => updateBot(bot, deltaTime, FINISH_Z, gameState))
        this.updateRemotePlayers(deltaTime)

        if (gameState.light !== 'waiting') {
            updateTimerDisplay(this.timer, gameState.timeRemaining)
        }
        if (this.hud) {
            this.updateHud()
        }
        this.touch?.setEnabled(gameState.status === 'playing')

        if (gameState.status === 'playing') {
            this.moveLocalPlayer(deltaTime)
            this.checkEndConditions()
        }
    }

    moveLocalPlayer(deltaTime) {
        const { camera, network } = this.game
        const { speed, sprintMultiplier } = GameConfig.player
        const player = this.player

        const movement = getMovementVector(player, keys.shift ? speed * sprintMultiplier : speed, deltaTime)
        const clamped = checkBoundaries(
            { x: player.position.x + movement.x, y: player.position.y + movement.y, z: player.position.z + movement.z },
            this.walls.userData.boundaries
        )
        player.position.set(clamped.x, clamped.y, clamped.z)

        const isMoving = keys.w || keys.a || keys.s || keys.d
        applyHeadBob(camera, isMoving, keys.shift, deltaTime)

        const last = this.lastSentPosition
        const moved =
            Math.abs(player.position.x - last.x) > POSITION_SEND_THRESHOLD ||
            Math.abs(player.position.y - last.y) > POSITION_SEND_THRESHOLD ||
            Math.abs(player.position.z - last.z) > POSITION_SEND_THRESHOLD

        if (moved) {
            network.sendPosition(
                { x: player.position.x, y: player.position.y, z: player.position.z },
                { x: player.rotation.x, y: player.rotation.y, z: player.rotation.z }
            )
            this.lastSentPosition = { x: player.position.x, y: player.position.y, z: player.position.z }
        }
    }

    updateHud() {
        const others = [...this.game.network.players.values()]
        const meStillIn = gameState.status !== 'eliminated'
        const z = this.player.position.z

        this.hud.update({
            light: gameState.light,
            turning: gameState.dollTurning,
            timeRemaining: gameState.timeRemaining,
            alive: others.filter(p => !p.eliminated).length + (meStillIn ? 1 : 0),
            total: others.length + 1,
            playing: gameState.status === 'playing',
            progress: Math.min(1, Math.max(0, (PLAYER_START_Z - z) / (PLAYER_START_Z - FINISH_Z))),
            metresLeft: Math.max(0, z - FINISH_Z)
        })
    }

    // Only one end condition may fire per frame
    checkEndConditions() {
        const { network } = this.game
        const position = this.player.position

        if (checkMovement(position)) {
            network.sendEliminated()
            createRLGLDefeatedUI('You moved during red light!')
        } else if (checkWinCondition(position.z)) {
            network.sendLevelComplete('rlgl')
            createRLGLVictoryUI()
        } else if (checkTimeout()) {
            network.sendEliminated()
            createRLGLDefeatedUI("Time's up!")
        }
    }

    // Create, move and remove meshes for the other players
    updateRemotePlayers(deltaTime) {
        const { network } = this.game

        network.players.forEach((data, id) => {
            let mesh = this.remotePlayers.get(id)
            if (!mesh) {
                mesh = this.add(MultiplayerPlayer(data.name, id))
                mesh.position.set(data.position.x, data.position.y, data.position.z)
                this.remotePlayers.set(id, mesh)
                return
            }

            if (data.eliminated) {
                // Fall over, then fade away like the bots
                mesh.rotation.x = Math.PI / 2
                fadeOut(mesh, deltaTime)
                return
            }

            targetPosition.set(data.position.x, data.position.y, data.position.z)
            const isMoving = mesh.position.distanceTo(targetPosition) > REMOTE_MOVING_DISTANCE
            mesh.position.lerp(targetPosition, REMOTE_PLAYER_SMOOTHING)
            if (data.rotation) {
                mesh.rotation.y = data.rotation.y
            }
            animateMultiplayerPlayer(mesh, deltaTime, isMoving)
        })

        this.remotePlayers.forEach((mesh, id) => {
            if (!network.players.has(id)) {
                mesh.removeFromParent()
                this.remotePlayers.delete(id)
            }
        })
    }

    removeLobby() {
        if (this.lobby) {
            this.lobby.remove()
            this.lobby = null
        }
    }

    exit() {
        setLookTarget(null, null)
        this.cameraRig.remove(this.game.camera)
        resetGame()

        this.removeLobby()
        if (this.hud) {
            this.hud.remove()
            this.hud = null
        }
        this.touch?.remove()
        this.touch = null
        hideWaitingOverlay()
        removeRLGLEndGameUI()

        super.exit()
    }
}
