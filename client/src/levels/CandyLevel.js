// client/src/levels/CandyLevel.js
// Candy Carving: trace the shape on a thin candy disc with a needle.
// The shared rules run here for instant feedback; the server replays the
// same needle samples to decide the result.
import * as THREE from 'three'
import { Level } from './Level.js'
import { setupIndoorScene } from '../core/scene.js'
import { setLookTarget } from '../core/controls.js'
import { queueMove, updateMoves } from '../game/tween.js'
import { createRoundHud } from '../ui/RoundHud.js'
import { el } from '../ui/dom.js'
import { CANDY_RULES, CANDY_SHAPES, createCarving, addSample, carvedFraction } from '@shared/candy.js'
import { createRng } from '@shared/random.js'
import { playSound } from '../core/sfx.js'

const DISC_RADIUS = 3
const DISC_TOP = 0.2
const TEXTURE_SIZE = 1024

// Shortest gap between needle samples, and how often they're sent
const SAMPLE_INTERVAL_MS = 12
const SEND_INTERVAL_MS = 150

const CRACK_COUNT = 6

const pointer = new THREE.Vector2()
const raycaster = new THREE.Raycaster()
const discPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -DISC_TOP)
const hit = new THREE.Vector3()

export class CandyLevel extends Level {
    enter(intro) {
        const { camera, network, renderer } = this.game

        setupIndoorScene(0x1b1410, 0.01)
        setLookTarget(null, null)
        this.add(camera)

        this.spectating = network.eliminated
        const shapeId = intro?.shapes?.[network.playerId]
            || CANDY_SHAPES[Math.floor(Math.random() * CANDY_SHAPES.length)]
        this.carving = createCarving(shapeId)
        this.cracks = makeCracks(createRng(shapeId.length * 7919))

        this.buildTable()
        this.buildCandy()
        this.buildNeedle()
        this.draw()

        this.playing = false     // between candy-start and the end of our carving
        this.startedAt = 0
        this.needleDown = false
        this.lastSampleAt = -Infinity
        this.outbox = []
        this.lastSend = 0
        this.shake = 0
        this.pieces = null
        this.others = new Map()  // id -> { carved, status }
        if (intro?.alive) {
            intro.alive.filter(p => p.id !== network.playerId)
                .forEach(p => this.others.set(p.id, { carved: 0, status: 'carving' }))
        }

        this.buildHud(shapeId)

        // Needle input. The canvas mustn't scroll or zoom the page on touch.
        this.canvas = renderer.domElement
        this.canvas.style.touchAction = 'none'
        this.onPointerDown = (e) => this.pointerDown(e)
        this.onPointerMove = (e) => this.pointerMove(e)
        this.onPointerUp = (e) => this.pointerUp(e)
        this.canvas.addEventListener('pointerdown', this.onPointerDown)
        window.addEventListener('pointermove', this.onPointerMove)
        window.addEventListener('pointerup', this.onPointerUp)
        window.addEventListener('pointercancel', this.onPointerUp)

        this.listenToServer()

        // Without a match (dev shortcut), carve straight away
        if (!intro) this.start(CANDY_RULES.durationMs)
    }

    // ========== SCENE ==========

    buildTable() {
        const table = this.add(new THREE.Mesh(
            new THREE.BoxGeometry(80, 1, 80),
            new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.8 })
        ))
        table.position.y = -0.5
        table.receiveShadow = true

        const lamp = this.add(new THREE.SpotLight(0xffe2b0, 120, 30, 0.7, 0.5, 1.5))
        lamp.position.set(2, 12, 4)
        lamp.target.position.set(0, 0, 0)
        this.add(lamp.target)
    }

    buildCandy() {
        this.candy = this.add(new THREE.Group())

        const disc = new THREE.Mesh(
            new THREE.CylinderGeometry(DISC_RADIUS, DISC_RADIUS * 1.02, DISC_TOP, 64),
            new THREE.MeshStandardMaterial({ color: 0xc8892e, roughness: 0.5 })
        )
        disc.position.y = DISC_TOP / 2
        disc.castShadow = true
        this.candy.add(disc)

        // The top face is a canvas we draw the shape, carving and cracks on
        this.canvas2d = document.createElement('canvas')
        this.canvas2d.width = this.canvas2d.height = TEXTURE_SIZE
        this.texture = new THREE.CanvasTexture(this.canvas2d)
        this.texture.colorSpace = THREE.SRGBColorSpace
        this.texture.anisotropy = 4
        const top = new THREE.Mesh(
            new THREE.CircleGeometry(DISC_RADIUS, 96),
            new THREE.MeshStandardMaterial({ map: this.texture, roughness: 0.35 })
        )
        top.rotation.x = -Math.PI / 2
        top.position.y = DISC_TOP + 0.002
        this.candy.add(top)
    }

    buildNeedle() {
        const metal = new THREE.MeshStandardMaterial({ color: 0xd8dde6, metalness: 0.9, roughness: 0.2 })
        this.needle = this.add(new THREE.Group())
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.004, 2.2, 8), metal)
        shaft.position.y = 1.1
        const eye = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 6, 12), metal)
        eye.position.y = 2.25
        this.needle.add(shaft, eye)
        this.needle.rotation.z = -0.35
        this.needle.visible = false
    }

    // Repaints the candy's top face
    draw() {
        const ctx = this.canvas2d.getContext('2d')
        const S = TEXTURE_SIZE
        const toPx = ([x, y]) => [(x + 1) / 2 * S, (1 - y) / 2 * S]

        const gradient = ctx.createRadialGradient(S * 0.45, S * 0.4, S * 0.05, S / 2, S / 2, S / 2)
        gradient.addColorStop(0, '#f2c36b')
        gradient.addColorStop(1, '#d19438')
        ctx.fillStyle = gradient
        ctx.fillRect(0, 0, S, S)

        const { outline, carved, status } = this.carving

        // The pressed-in outline
        ctx.lineJoin = ctx.lineCap = 'round'
        ctx.strokeStyle = 'rgba(120, 70, 20, 0.75)'
        ctx.lineWidth = 7
        ctx.beginPath()
        outline.forEach((p, i) => (i === 0 ? ctx.moveTo(...toPx(p)) : ctx.lineTo(...toPx(p))))
        ctx.closePath()
        ctx.stroke()

        if (status === 'done') {
            // The shape has popped out: show it lifted from a darker hollow
            ctx.fillStyle = 'rgba(60, 30, 10, 0.55)'
            ctx.fill()
        }

        // Carved grooves
        ctx.strokeStyle = '#3a1f0a'
        ctx.lineWidth = 12
        ctx.beginPath()
        outline.forEach((p, i) => {
            const next = (i + 1) % outline.length
            if (carved[i] && carved[next]) {
                ctx.moveTo(...toPx(p))
                ctx.lineTo(...toPx(outline[next]))
            }
        })
        ctx.stroke()

        // Cracks spread in from the edge as damage builds up
        const damage = this.carving.crack * CRACK_COUNT
        ctx.strokeStyle = status === 'broken' ? '#2a0f00' : 'rgba(70, 30, 5, 0.85)'
        ctx.lineWidth = status === 'broken' ? 6 : 3
        this.cracks.forEach((crack, i) => {
            const amount = Math.max(0, Math.min(1, damage - i))
            if (amount <= 0) return
            const points = crack.slice(0, Math.max(2, Math.ceil(crack.length * amount)))
            ctx.beginPath()
            points.forEach((p, j) => (j === 0 ? ctx.moveTo(...toPx(p)) : ctx.lineTo(...toPx(p))))
            ctx.stroke()
        })

        this.texture.needsUpdate = true
        this.dirty = false
    }

    // ========== HUD ==========

    buildHud(shapeId) {
        this.hud = createRoundHud({ title: 'Candy Carving' })
        this.hud.setTimer(null)
        this.hud.setPlayers(this.others.size + (this.spectating ? 0 : 1), this.others.size + 1)

        this.carvedFill = el('div', { className: 'meter__fill' })
        this.carvedLabel = el('span', { text: '0%' })
        this.crackFill = el('div', { className: 'meter__fill' })
        this.crackLabel = el('span', { text: '0%' })
        if (!this.spectating) {
            this.hud.panel.append(el('div', { className: 'panel-card' }, [
                el('div', {}, [
                    el('div', { className: 'meter-label' }, [el('span', { text: 'Carved' }), this.carvedLabel]),
                    el('div', { className: 'meter' }, this.carvedFill)
                ]),
                el('div', {}, [
                    el('div', { className: 'meter-label' }, [el('span', { text: 'Cracks' }), this.crackLabel]),
                    el('div', { className: 'meter meter--danger' }, this.crackFill)
                ])
            ]))
        }

        this.othersList = el('ul', { className: 'side-list' })
        document.querySelector('.hud').append(this.othersList)
        this.refreshOthers()

        this.hud.setStatus(this.spectating
            ? "You're out. Watch the others carve."
            : `Your shape: ${shapeId}. Get ready…`)
    }

    refreshMeters() {
        if (this.spectating) return
        const carved = Math.round(carvedFraction(this.carving) * 100)
        const crack = Math.round(this.carving.crack * 100)
        this.carvedFill.style.width = `${carved}%`
        this.carvedLabel.textContent = `${carved}%`
        this.crackFill.style.width = `${crack}%`
        this.crackLabel.textContent = `${crack}%`
    }

    refreshOthers() {
        const { network } = this.game
        this.othersList.replaceChildren(...[...this.others].map(([id, other]) => {
            const state = { done: 'safe', broken: 'out', out: 'out' }[other.status] || ''
            const text = { done: '✓', broken: 'cracked', out: 'out' }[other.status] || `${Math.round(other.carved * 100)}%`
            return el('li', { attrs: { 'data-state': state } }, [
                el('span', { className: 'side-list__name', text: network.nameOf(id) }),
                el('span', { text })
            ])
        }))
        const alive = [...this.others.values()].filter(o => o.status !== 'broken' && o.status !== 'out').length
        const meIn = !this.spectating && this.carving.status !== 'broken'
        this.hud.setPlayers(alive + (meIn ? 1 : 0), this.others.size + 1)
    }

    // ========== INPUT ==========

    start(durationMs) {
        this.hud.setTimer(durationMs)
        if (this.spectating) return
        this.playing = true
        this.startedAt = performance.now()
        this.needle.visible = true
        this.hud.setStatus('Hold down and trace the line. Slow and steady!')
    }

    // Where the pointer meets the candy, in the shared rules' unit coordinates
    pointerToCandy(e) {
        const rect = this.canvas.getBoundingClientRect()
        pointer.set(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1
        )
        raycaster.setFromCamera(pointer, this.game.camera)
        if (!raycaster.ray.intersectPlane(discPlane, hit)) return null
        return { x: hit.x / DISC_RADIUS, y: -hit.z / DISC_RADIUS, world: hit }
    }

    pointerDown(e) {
        if (!this.playing) return
        e.preventDefault()
        this.needleDown = true
        this.canvas.setPointerCapture?.(e.pointerId)
        this.sample(e, true)
    }

    pointerMove(e) {
        if (!this.playing) return
        this.sample(e, false)
    }

    pointerUp(e) {
        if (!this.playing || !this.needleDown) return
        this.needleDown = false
        this.sample(e, true)
    }

    sample(e, force) {
        const point = this.pointerToCandy(e)
        if (!point) return

        this.needle.position.set(point.world.x, this.needleDown ? DISC_TOP - 0.05 : DISC_TOP + 0.35, point.world.z)
        // Only the needle's path on the candy matters; lifting it is sent with force
        if (!this.needleDown && !force) return

        const t = Math.round(performance.now() - this.startedAt)
        if (!force && t - this.lastSampleAt < SAMPLE_INTERVAL_MS) return
        this.lastSampleAt = t

        // Round once, and use the same numbers here and on the server
        const wire = [round4(point.x), round4(point.y), t, this.needleDown ? 1 : 0]
        this.outbox.push(wire)

        const before = this.carving.status
        const beforeCarved = this.carving.carvedCount
        const beforeCrack = this.carving.crack
        addSample(this.carving, { x: wire[0], y: wire[1], t, down: Boolean(wire[3]) })

        if (this.carving.carvedCount !== beforeCarved || this.carving.crack !== beforeCrack) {
            this.dirty = true
            this.refreshMeters()
        }
        if (this.carving.crack > beforeCrack) {
            this.shake = 0.15
            // At most a few crack sounds a second while pressing too hard
            if (performance.now() - (this.lastCrackSound || 0) > 180) {
                this.lastCrackSound = performance.now()
                playSound('crack')
            }
        }
        if (this.carving.status !== before) this.finishCarving()
    }

    flush() {
        if (this.outbox.length === 0) return
        // Stay within the server's limit per message
        while (this.outbox.length) {
            this.game.network.sendCandyTrace(this.outbox.splice(0, CANDY_RULES.maxSamplesPerMessage))
        }
        this.lastSend = performance.now()
    }

    finishCarving() {
        this.flush()
        this.playing = false
        this.needleDown = false
        this.needle.visible = false
        this.draw()
        this.refreshMeters()

        if (this.carving.status === 'done') {
            this.hud.setStatus('You carved it out! Waiting for the others…', 'good')
            this.popShape()
            playSound('pop')
        } else {
            this.hud.setStatus('Your candy cracked!', 'bad')
            this.shake = 0.6
            playSound('snap')
        }
    }

    // The carved shape lifts out of the disc
    popShape() {
        const shape = new THREE.Shape(this.carving.outline.map(([x, y]) => new THREE.Vector2(x * DISC_RADIUS, y * DISC_RADIUS)))
        const piece = this.add(new THREE.Mesh(
            new THREE.ExtrudeGeometry(shape, { depth: DISC_TOP, bevelEnabled: false }),
            new THREE.MeshStandardMaterial({ color: 0xf0bd5c, roughness: 0.4, emissive: 0x3a2405 })
        ))
        piece.rotation.x = -Math.PI / 2
        piece.position.y = 0
        piece.castShadow = true
        this.pieces = [piece]
        queueMove(piece, new THREE.Vector3(0, 0.9, 0), { seconds: 0.8, arc: 0.3 })
    }

    // ========== SERVER EVENTS ==========

    listenToServer() {
        const { network } = this.game

        this.listen('candy-start', ({ durationMs }) => this.start(durationMs))

        this.listen('candy-progress', ({ id, carved, status }) => {
            if (id === network.playerId) return
            this.others.set(id, { carved, status })
            this.refreshOthers()
        })

        // The server has the final say on our candy
        this.listen('local-eliminated', ({ reason }) => {
            if (this.carving.status === 'carving') {
                this.playing = false
                this.needle.visible = false
                this.hud.setStatus(reason === 'timeout' ? "Time's up! You're out." : 'Your candy cracked!', 'bad')
            }
            this.hud.setTimer(null)
        })

        this.listen('player-left', ({ id }) => {
            if (!this.others.has(id)) return
            this.others.set(id, { ...this.others.get(id), status: 'out' })
            this.refreshOthers()
        })
    }

    // ========== EVERY FRAME ==========

    update(deltaTime, now) {
        if (!this.candy) return

        if (this.playing && now - this.lastSend > SEND_INTERVAL_MS) this.flush()
        if (this.dirty) this.draw()
        if (this.pieces) updateMoves(this.pieces, deltaTime)

        // A small shake whenever the candy takes damage
        if (this.shake > 0) {
            this.shake = Math.max(0, this.shake - deltaTime)
            const amount = this.shake * 0.15
            this.candy.position.set((Math.random() - 0.5) * amount, 0, (Math.random() - 0.5) * amount)
        } else {
            this.candy.position.set(0, 0, 0)
        }

        // Keep the whole candy in view on tall, narrow screens
        const { camera } = this.game
        const fit = Math.max(1, 0.9 / camera.aspect)
        camera.position.set(0, 8.2 * fit, 3.4 * fit)
        camera.lookAt(0, 0, 0.3)
    }

    exit() {
        this.flush()
        this.canvas.style.touchAction = ''
        this.canvas.removeEventListener('pointerdown', this.onPointerDown)
        window.removeEventListener('pointermove', this.onPointerMove)
        window.removeEventListener('pointerup', this.onPointerUp)
        window.removeEventListener('pointercancel', this.onPointerUp)
        this.hud.remove()
        this.texture.dispose()
        this.candy = null
        this.pieces = null
        super.exit()
    }
}

const round4 = (n) => Math.round(n * 10000) / 10000

// Jagged lines from the rim towards the middle, in unit coordinates
function makeCracks(random) {
    return Array.from({ length: CRACK_COUNT }, (_, i) => {
        let angle = (i / CRACK_COUNT) * Math.PI * 2 + random() * 0.6
        let r = 0.98
        const points = []
        while (r > 0.15) {
            points.push([Math.cos(angle) * r, Math.sin(angle) * r])
            r -= 0.07 + random() * 0.08
            angle += (random() - 0.5) * 0.5
        }
        return points
    })
}
