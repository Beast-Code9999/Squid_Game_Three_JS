// client/src/levels/RLGLLevel.js
// Red Light Green Light, including the lobby (instructions, ready-up, countdown)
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
import { Bot, updateBot } from '../game/bot.js'
import { MultiplayerPlayer } from '../game/MultiplayerPlayer.js'
import { createReadyUI } from '../ui/ReadyUI.js'
import { createRLGLInstructions } from '../ui/InstructionsUI.js'
import { createRLGLDefeatedUI, createRLGLVictoryUI, removeRLGLEndGameUI } from '../ui/RLGLEndGameUI.js'
import { showWaitingOverlay, updateWaitingOverlay, hideWaitingOverlay } from '../ui/WaitingOverlay.js'
import { createEndGameUI } from '../game/tugofwar/EndGameUI.js'

const BOT_COUNT = 15

// Only send our position when it has moved at least this far
const POSITION_SEND_THRESHOLD = 0.1

// How quickly other players' meshes catch up with their reported position
const REMOTE_PLAYER_SMOOTHING = 0.1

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
        this.lastSentPosition = { x: Infinity, y: Infinity, z: Infinity }

        this.setUpLobby()
        this.listenToServer()
    }

    // ========== LOBBY ==========

    setUpLobby() {
        const { network } = this.game

        this.readyUI = createReadyUI()
        this.isReady = false
        this.instructionsRead = false

        createRLGLInstructions().then(() => {
            this.instructionsRead = true
        })

        this.readyUI.readyButton.addEventListener('click', () => {
            if (!this.instructionsRead) return

            this.isReady = !this.isReady
            if (this.isReady) {
                network.sendReady()
                this.readyUI.readyButton.textContent = 'NOT READY'
                this.readyUI.readyButton.style.background = '#ff6b6b'
            } else {
                network.sendNotReady()
                this.readyUI.readyButton.textContent = 'READY'
                this.readyUI.readyButton.style.background = '#4ecdc4'
            }
        })
    }

    showCountdown(count) {
        const display = this.readyUI.countdownDisplay
        if (count > 0) {
            display.style.display = 'block'
            display.textContent = count
            // Restart the pulse animation for each number
            display.style.animation = 'none'
            this.later(() => {
                display.style.animation = 'pulse 1s ease-in-out'
            }, 10)
            this.readyUI.container.style.display = 'none'
        } else {
            display.textContent = 'GO!'
            this.later(() => {
                display.style.display = 'none'
            }, 500)
        }
    }

    // ========== SERVER EVENTS ==========

    listenToServer() {
        this.listen('player-ready-update', (data) => {
            let status = `${data.totalReady}/${data.totalPlayers} players ready`
            if (data.totalPlayers < 2) {
                status += ' (Need at least 2 players)'
            }
            this.readyUI.readyStatus.textContent = status
        })

        this.listen('countdown', (data) => this.showCountdown(data.count))

        this.listen('game-start', (data) => {
            this.readyUI.container.style.display = 'none'
            // The seed gives every player the same red/green light timeline
            startGame(data.seed)
        })

        // The server eliminated us: it saw us move during red light, or time ran out
        this.listen('local-eliminated', (data) => {
            if (!eliminateLocalPlayer()) return
            createRLGLDefeatedUI(data.reason === 'moved' ? 'You moved during red light!' : "Time's up!")
        })

        this.listen('wait-for-players', (data) => showWaitingOverlay(data.completed, data.total))
        this.listen('rlgl-completion-update', (data) => updateWaitingOverlay(data.completed, data.total))

        this.listen('all-players-ready-tug', () => {
            hideWaitingOverlay()
            this.later(() => this.game.levels.switchTo('tug'), 1000)
        })

        // Everyone else was eliminated or left: we win outright
        this.listen('game-over', (data) => {
            if (!data.winner || data.winner.id !== this.game.network.playerId) return
            hideWaitingOverlay()
            removeRLGLEndGameUI()
            createEndGameUI(true, { name: 'You' }, null, { eliminatedCount: data.eliminatedCount || 0 })
        })
    }

    // ========== EVERY FRAME ==========

    update(deltaTime, now) {
        updateMatch(now)
        updateDoll(this.doll)
        this.bots.forEach(bot => updateBot(bot, deltaTime, FINISH_Z, gameState))
        this.updateRemotePlayers()

        if (gameState.light !== 'waiting') {
            updateTimerDisplay(this.timer, gameState.timeRemaining)
        }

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
    updateRemotePlayers() {
        const { network } = this.game

        network.players.forEach((data, id) => {
            let mesh = this.remotePlayers.get(id)
            if (!mesh) {
                mesh = this.add(MultiplayerPlayer(data.name))
                mesh.position.set(data.position.x, data.position.y, data.position.z)
                this.remotePlayers.set(id, mesh)
                return
            }

            targetPosition.set(data.position.x, data.position.y, data.position.z)
            mesh.position.lerp(targetPosition, REMOTE_PLAYER_SMOOTHING)
            if (data.rotation) {
                mesh.rotation.y = data.rotation.y
            }
            mesh.visible = !data.eliminated
        })

        this.remotePlayers.forEach((mesh, id) => {
            if (!network.players.has(id)) {
                mesh.removeFromParent()
                this.remotePlayers.delete(id)
            }
        })
    }

    exit() {
        setLookTarget(null, null)
        this.cameraRig.remove(this.game.camera)
        resetGame()

        this.readyUI.container.remove()
        this.readyUI.countdownDisplay.remove()
        hideWaitingOverlay()
        removeRLGLEndGameUI()

        super.exit()
    }
}
