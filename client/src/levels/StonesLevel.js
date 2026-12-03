// client/src/levels/StonesLevel.js
// Stepping Stones: a bridge of paired tiles over a drop. Players cross one
// at a time; one tile of each pair breaks.
import * as THREE from 'three'
import { Level } from './Level.js'
import { setupIndoorScene } from '../core/scene.js'
import { setLookTarget } from '../core/controls.js'
import { MultiplayerPlayer, animateMultiplayerPlayer } from '../game/MultiplayerPlayer.js'
import { queueMove, clearMoves, isMoving, updateMoves } from '../game/tween.js'
import { createRoundHud } from '../ui/RoundHud.js'
import { el } from '../ui/dom.js'
import { LEFT, RIGHT } from '@shared/stones.js'
import { playSound } from '../core/sfx.js'

const ROW_GAP = 4.5
const TILE_X = 2.2
const TILE_SIZE = 3
const START_EDGE_Z = 1.5
const FALL_DEPTH = -70

const HOP_SECONDS = 0.35
const JUMP_SECONDS = 0.6
const FALL_SECONDS = 1.4

const CAMERA_OFFSET = new THREE.Vector3(5, 6.5, 9)

const rowZ = (row) => -2.5 - row * ROW_GAP
const tileX = (side) => (side === LEFT ? -TILE_X : TILE_X)
const tileSpot = (row, side) => new THREE.Vector3(tileX(side), 0, rowZ(row))

export class StonesLevel extends Level {
    enter(intro) {
        const { camera, network } = this.game

        setupIndoorScene(0x070a18, 0.018)
        setLookTarget(null, null)
        this.add(camera)

        // Without a match (dev shortcut), show a bridge with just us on it
        this.order = intro?.order || [network.playerId || 'me']
        this.rows = intro?.rows || 4
        this.spectating = network.eliminated

        this.safeSides = new Array(this.rows).fill(null) // learnt one jump at a time
        this.tiles = []
        this.shards = new Set()
        this.finishers = 0
        this.buildBridge()

        this.players = new Map() // id -> { mesh, state: 'waiting' | 'crossing' | 'fell' | 'safe', row }
        this.order.forEach((id, i) => {
            const mesh = this.add(MultiplayerPlayer(network.nameOf(id), id))
            mesh.position.copy(this.queueSpot(i))
            this.players.set(id, { mesh, state: 'waiting', row: -1 })
        })

        this.turn = null
        this.cameraTarget = new THREE.Vector3(0, 0, -4)
        camera.position.copy(this.cameraTarget).add(CAMERA_OFFSET)
        camera.lookAt(this.cameraTarget)

        this.hud = createRoundHud({ title: 'Stepping Stones' })
        this.hud.setTimer(null)
        this.queueList = el('ol', { className: 'side-list' })
        document.querySelector('.hud').append(this.queueList)
        this.buildControls()
        this.refreshHud()
        this.hud.setStatus(this.spectating ? "You're out. Watch the others cross." : 'Get ready…')

        this.onKey = (e) => this.handleKey(e)
        window.addEventListener('keydown', this.onKey)

        this.listenToServer()
    }

    // ========== SCENE ==========

    buildBridge() {
        const steel = new THREE.MeshStandardMaterial({ color: 0x3a4152, metalness: 0.8, roughness: 0.35 })
        const platform = new THREE.MeshStandardMaterial({ color: 0x5b4636, roughness: 0.9 })
        this.glass = new THREE.MeshStandardMaterial({
            color: 0x9fd8ff,
            transparent: true,
            opacity: 0.55,
            roughness: 0.05,
            metalness: 0.1,
            emissive: 0x16324a
        })
        this.safeGlass = this.glass.clone()
        this.safeGlass.emissive = new THREE.Color(0x1f6b3a)

        const startDepth = 7
        const start = this.add(new THREE.Mesh(new THREE.BoxGeometry(11, 1, startDepth), platform))
        start.position.set(0, -0.5, START_EDGE_Z + startDepth / 2)
        start.receiveShadow = true

        const endZ = rowZ(this.rows - 1) - 2.5
        const end = this.add(new THREE.Mesh(new THREE.BoxGeometry(11, 1, 7), platform))
        end.position.set(0, -0.5, endZ - 3.5)
        end.receiveShadow = true
        this.endZ = endZ - 2

        // Beams under each line of tiles
        const length = START_EDGE_Z - endZ
        for (const x of [-TILE_X - TILE_SIZE / 2, -TILE_X + TILE_SIZE / 2, TILE_X - TILE_SIZE / 2, TILE_X + TILE_SIZE / 2]) {
            const beam = this.add(new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, length), steel))
            beam.position.set(x, -0.3, (START_EDGE_Z + endZ) / 2)
            beam.castShadow = true
        }

        const tileGeometry = new THREE.BoxGeometry(TILE_SIZE, 0.2, TILE_SIZE)
        for (let row = 0; row < this.rows; row++) {
            const pair = [LEFT, RIGHT].map(side => {
                const tile = this.add(new THREE.Mesh(tileGeometry, this.glass))
                tile.position.set(tileX(side), -0.1, rowZ(row))
                tile.receiveShadow = true
                return tile
            })
            this.tiles.push(pair)
        }

        // Lamps along the bridge so it stands out from the dark
        for (let row = 0; row < this.rows; row += 3) {
            const lamp = this.add(new THREE.PointLight(0x9fd8ff, 25, 18, 1.5))
            lamp.position.set(0, 4, rowZ(row))
        }
    }

    queueSpot(index) {
        return new THREE.Vector3(((index % 5) - 2) * 1.8, 0, START_EDGE_Z + 1.8 + Math.floor(index / 5) * 1.8)
    }

    // Where a player waiting to jump onto `row` stands
    approachSpot(row) {
        if (row === 0) return new THREE.Vector3(0, 0, START_EDGE_Z)
        return tileSpot(row - 1, this.safeSides[row - 1])
    }

    // Hop along the known safe tiles from wherever the player is up to `row`
    walkTo(player, row) {
        if (player.row < 0) {
            queueMove(player.mesh, new THREE.Vector3(0, 0, START_EDGE_Z), { seconds: 0.6 })
        }
        for (let r = Math.max(player.row + 1, 0); r < row; r++) {
            if (this.safeSides[r] == null) break
            queueMove(player.mesh, tileSpot(r, this.safeSides[r]), { seconds: HOP_SECONDS, arc: 0.8 })
            player.row = r
        }
    }

    shatter(row, side) {
        const tile = this.tiles[row][side]
        if (!tile.parent) return
        tile.removeFromParent()

        // Shards that tumble away
        const shardGeometry = new THREE.BoxGeometry(0.5, 0.08, 0.5)
        for (let i = 0; i < 14; i++) {
            const shard = this.add(new THREE.Mesh(shardGeometry, this.glass))
            shard.position.set(
                tile.position.x + (Math.random() - 0.5) * TILE_SIZE,
                0,
                tile.position.z + (Math.random() - 0.5) * TILE_SIZE
            )
            shard.rotation.set(Math.random() * 3, Math.random() * 3, 0)
            queueMove(shard, shard.position.clone().add(new THREE.Vector3(0, FALL_DEPTH, 0)), {
                seconds: 1 + Math.random() * 0.6,
                ease: 'in',
                onDone: () => {
                    shard.removeFromParent()
                    this.shards.delete(shard)
                }
            })
            this.shards.add(shard)
        }
    }

    revealSafe(row, safeSide) {
        this.safeSides[row] = safeSide
        this.tiles[row][safeSide].material = this.safeGlass
    }

    // ========== CONTROLS AND HUD ==========

    buildControls() {
        this.leftButton = el('button', { className: 'btn', text: '◀ Left', onClick: () => this.jump(LEFT) })
        this.rightButton = el('button', { className: 'btn', text: 'Right ▶', onClick: () => this.jump(RIGHT) })
        this.controls = el('div', { className: 'btn-row' }, [this.leftButton, this.rightButton])
        this.controls.hidden = true
        this.hud.panel.append(this.controls)
    }

    myTurn() {
        return this.turn && this.turn.playerId === this.game.network.playerId && !this.turn.jumped
    }

    handleKey(e) {
        if (!this.myTurn()) return
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') this.jump(LEFT)
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') this.jump(RIGHT)
    }

    jump(side) {
        if (!this.myTurn()) return
        this.turn.jumped = true
        this.controls.hidden = true
        this.hud.setStatus('Jumping…')
        playSound('click')
        this.game.network.sendStonesJump(side)
    }

    refreshHud() {
        const states = [...this.players.values()]
        this.hud.setPlayers(states.filter(p => p.state !== 'fell').length, states.length)

        const { network } = this.game
        this.queueList.replaceChildren(...this.order.map(id => {
            const player = this.players.get(id)
            let state = player.state === 'fell' ? 'out' : player.state
            if (this.turn && this.turn.playerId === id) state = 'active'
            const mark = { out: '✗', safe: '✓', active: '▶' }[state] || ''
            return el('li', { attrs: { 'data-state': state } }, [
                el('span', { className: 'side-list__name', text: network.nameOf(id) }),
                el('span', { text: mark })
            ])
        }))
    }

    // ========== SERVER EVENTS ==========

    listenToServer() {
        const { network } = this.game

        this.listen('stones-turn', ({ playerId, row, turnMs }) => {
            const player = this.players.get(playerId)
            if (!player) return
            this.turn = { playerId, row }
            player.state = 'crossing'
            this.walkTo(player, row)
            queueMove(player.mesh, this.approachSpot(row), { seconds: 0.3 })

            this.hud.setTimer(turnMs)
            if (playerId === network.playerId) {
                this.controls.hidden = false
                this.hud.setStatus(`Your turn! Row ${row + 1} of ${this.rows}: left or right?`, 'good')
                playSound('turn')
                this.leftButton.focus()
            } else {
                this.controls.hidden = true
                this.hud.setStatus(`${network.nameOf(playerId)} is choosing… (row ${row + 1} of ${this.rows})`)
            }
            this.refreshHud()
        })

        this.listen('stones-result', ({ playerId, row, side, safe, safeSide, timedOut }) => {
            const player = this.players.get(playerId)
            this.turn = null
            this.controls.hidden = true
            this.hud.setTimer(null)
            if (!player) return

            const name = network.nameOf(playerId)
            const prefix = timedOut ? `${name} ran out of time and jumped. ` : ''

            queueMove(player.mesh, tileSpot(row, side), {
                seconds: JUMP_SECONDS,
                arc: 1.6,
                onDone: () => {
                    if (safe) {
                        this.revealSafe(row, safeSide)
                        playSound('land')
                        return
                    }
                    this.shatter(row, side)
                    playSound('glass')
                    this.revealSafe(row, safeSide)
                    player.mesh.userData.falling = true
                    queueMove(player.mesh, tileSpot(row, side).add(new THREE.Vector3(0, FALL_DEPTH, 0)), {
                        seconds: FALL_SECONDS,
                        ease: 'in',
                        onDone: () => { player.mesh.visible = false }
                    })
                }
            })
            player.row = row

            if (safe) {
                const across = row === this.rows - 1
                if (across) {
                    player.state = 'safe'
                    queueMove(player.mesh, this.finishSpot(), { seconds: 0.8, arc: 0.5 })
                }
                this.hud.setStatus(prefix + (across
                    ? `${name} made it across!`
                    : `${name} landed safely.`), 'good')
            } else {
                player.state = 'fell'
                this.hud.setStatus(prefix + (playerId === network.playerId ? 'The tile broke. You fell!' : `${name} fell!`), 'bad')
            }
            this.refreshHud()
        })

        // The path is known: everyone left walks across
        this.listen('stones-crossed', ({ playerIds, path }) => {
            path.forEach((side, row) => this.revealSafe(row, side))
            playerIds.forEach((id, i) => {
                const player = this.players.get(id)
                if (!player) return
                player.state = 'safe'
                this.later(() => {
                    this.walkTo(player, this.rows)
                    queueMove(player.mesh, this.finishSpot(), { seconds: 0.6, arc: 0.5 })
                }, i * 250)
            })
            const iMadeIt = playerIds.includes(network.playerId)
            this.hud.setStatus(iMadeIt ? 'The path is known. You walk across!' : 'The path is known. Everyone left walks across.', 'good')
            this.refreshHud()
        })

        this.listen('player-left', ({ id }) => {
            const player = this.players.get(id)
            if (!player) return
            player.state = 'fell'
            player.mesh.visible = false
            this.refreshHud()
        })
    }

    finishSpot() {
        const i = this.finishers++
        return new THREE.Vector3(((i % 5) - 2) * 1.8, 0, this.endZ - Math.floor(i / 5) * 1.8)
    }

    // ========== EVERY FRAME ==========

    update(deltaTime) {
        if (!this.players) return

        const meshes = [...this.players.values()].map(p => p.mesh)
        updateMoves(meshes, deltaTime)
        updateMoves(this.shards, deltaTime)
        meshes.forEach(mesh => {
            if (mesh.userData.falling) mesh.rotation.x += deltaTime * 3
            animateMultiplayerPlayer(mesh, deltaTime, isMoving(mesh))
        })

        // Follow whoever is on the bridge
        const focus = this.turn ? this.players.get(this.turn.playerId)?.mesh : null
        if (focus && !focus.userData.falling) {
            this.cameraTarget.lerp(new THREE.Vector3(0, 0, focus.position.z - 4), smoothing(0.05, deltaTime))
        }
        const { camera } = this.game
        camera.position.lerp(this.cameraTarget.clone().add(CAMERA_OFFSET), smoothing(0.05, deltaTime))
        camera.lookAt(this.cameraTarget)
    }

    exit() {
        window.removeEventListener('keydown', this.onKey)
        this.hud.remove()
        this.players.forEach(p => clearMoves(p.mesh))
        this.players = null
        this.shards.clear()
        super.exit()
    }
}

function smoothing(factorAt60fps, deltaTime) {
    return 1 - Math.pow(1 - factorAt60fps, deltaTime * 60)
}
