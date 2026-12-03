// client/src/levels/MarblesLevel.js
// Marbles: two players face each other and bet marbles on odd or even.
// Shows the local player's pair, or another pair for players who sit out.
import * as THREE from 'three'
import { Level } from './Level.js'
import { setupIndoorScene } from '../core/scene.js'
import { setLookTarget } from '../core/controls.js'
import { MultiplayerPlayer, animateMultiplayerPlayer } from '../game/MultiplayerPlayer.js'
import { queueMove, clearMoves, updateMoves } from '../game/tween.js'
import { createRoundHud } from '../ui/RoundHud.js'
import { el, plural } from '../ui/dom.js'
import { MARBLES_RULES } from '@shared/marbles.js'
import { playSound } from '../core/sfx.js'

const MARBLE_RADIUS = 0.09
const PILE_Z = 1.1
const PLAYER_Z = 2.4

export class MarblesLevel extends Level {
    enter(intro) {
        const { camera, network } = this.game

        setupIndoorScene(0x2a1d14, 0.03)
        setLookTarget(null, null)
        this.add(camera)
        this.buildYard()

        const me = network.playerId || 'me'
        this.pairs = new Map()
        for (const pair of intro?.pairs || [{ id: 0, players: [me, 'opponent'] }]) {
            this.pairs.set(pair.id, {
                ...pair,
                marbles: Object.fromEntries(pair.players.map(id => [id, MARBLES_RULES.startMarbles])),
                over: false,
                winnerId: null
            })
        }
        this.bye = intro?.bye || null
        this.myPair = [...this.pairs.values()].find(p => p.players.includes(me)) || null
        this.turn = null
        this.marbleMeshes = []
        this.people = []

        this.hud = createRoundHud({ title: 'Marbles' })
        this.hud.setTimer(null)
        this.pairList = el('ul', { className: 'side-list' })
        document.querySelector('.hud').append(this.pairList)
        this.card = el('div', { className: 'panel-card' })
        this.hud.panel.append(this.card)

        this.showPair(this.myPair || [...this.pairs.values()][0])

        if (this.myPair) {
            this.hud.setStatus(`You play against ${network.nameOf(this.opponentId())}.`)
        } else if (me === this.bye) {
            this.hud.setStatus('Odd one out: you go through without playing. Watch the others.', 'good')
        } else {
            this.hud.setStatus("You're out. Watch the others play.")
        }
        this.refreshList()
        this.renderCard()
        this.listenToServer()
    }

    // ========== SCENE ==========

    buildYard() {
        const ground = this.add(new THREE.Mesh(
            new THREE.CircleGeometry(30, 48),
            new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 1 })
        ))
        ground.rotation.x = -Math.PI / 2
        ground.receiveShadow = true

        // A ring of warm lanterns, with a gap behind the camera
        for (let i = 0; i < 5; i++) {
            const angle = Math.PI * 0.75 + (i / 5) * Math.PI * 1.5
            const lamp = this.add(new THREE.PointLight(0xffb86b, 22, 16, 1.6))
            lamp.position.set(Math.cos(angle) * 7, 3.5, -Math.abs(Math.sin(angle)) * 7 + 1)
            const bulb = this.add(new THREE.Mesh(
                new THREE.SphereGeometry(0.18, 12, 12),
                new THREE.MeshBasicMaterial({ color: 0xffd9a0 })
            ))
            bulb.position.copy(lamp.position)
        }
    }

    // Puts the pair's two players and their marbles in the middle of the yard
    showPair(pair) {
        this.people.forEach(p => p.removeFromParent())
        this.marbleMeshes.forEach(m => m.removeFromParent())
        this.people = []
        this.marbleMeshes = []
        this.shownPair = pair
        if (!pair) return

        const { network, camera } = this.game
        // The local player (or the first of the pair) stands nearest the camera
        const [near, far] = pair.players.includes(network.playerId)
            ? [network.playerId, pair.players.find(id => id !== network.playerId)]
            : pair.players
        this.nearFar = [near, far]
        this.sides = { [near]: 1, [far]: -1 }

        for (const id of [near, far]) {
            const person = this.add(MultiplayerPlayer(network.nameOf(id), id))
            person.position.set(0, 0, PLAYER_Z * this.sides[id])
            person.rotation.y = this.sides[id] === 1 ? 0 : Math.PI
            this.people.push(person)
        }

        // One mesh per marble, so they can roll from pile to pile
        const total = pair.players.reduce((sum, id) => sum + pair.marbles[id], 0)
        const geometry = new THREE.SphereGeometry(MARBLE_RADIUS, 16, 12)
        for (let i = 0; i < total; i++) {
            const marble = this.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
                color: new THREE.Color().setHSL(Math.random(), 0.75, 0.55),
                roughness: 0.1,
                metalness: 0.1
            })))
            marble.castShadow = true
            this.marbleMeshes.push(marble)
        }
        let index = 0
        for (const id of [near, far]) {
            for (let i = 0; i < pair.marbles[id]; i++) {
                const marble = this.marbleMeshes[index++]
                marble.userData.owner = id
                marble.position.copy(this.pileSpot(id, i))
            }
        }

        camera.position.set(3.2, 3.4, 6.2)
        camera.lookAt(0, 0.6, -0.4)
    }

    // A loose heap: a sunflower spiral, stacked a little in the middle
    pileSpot(owner, i) {
        const angle = i * 2.4
        const r = 0.13 * Math.sqrt(i)
        const layer = i > 12 ? MARBLE_RADIUS * 1.6 : 0
        return new THREE.Vector3(
            Math.cos(angle) * r * 0.9,
            MARBLE_RADIUS + layer,
            PILE_Z * this.sides[owner] + Math.sin(angle) * r * 0.6
        )
    }

    // Roll marbles across to match the new counts
    moveMarbles(pair) {
        if (pair !== this.shownPair) return
        const counts = {}
        pair.players.forEach(id => { counts[id] = 0 })
        this.marbleMeshes.forEach(m => counts[m.userData.owner]++)

        const [a, b] = pair.players
        const [from, to] = counts[a] > pair.marbles[a] ? [a, b] : [b, a]
        let moving = counts[from] - pair.marbles[from]

        let landed = counts[to]
        let delay = 0
        for (const marble of [...this.marbleMeshes].reverse()) {
            if (moving <= 0) break
            if (marble.userData.owner !== from) continue
            marble.userData.owner = to
            const target = this.pileSpot(to, landed++)
            this.later(() => queueMove(marble, target, { seconds: 0.7, arc: 1.2 }), delay)
            delay += 90
            moving--
        }
    }

    opponentId() {
        return this.myPair?.players.find(id => id !== this.game.network.playerId)
    }

    // ========== PANEL ==========

    renderCard() {
        const { network } = this.game
        const pair = this.shownPair
        if (!pair) {
            this.card.replaceChildren(el('p', { text: 'No games to watch.' }))
            return
        }

        const [near, far] = this.nearFar
        const score = el('p', { className: 'subtitle', text: `${network.nameOf(near)} ${pair.marbles[near]} · ${pair.marbles[far]} ${network.nameOf(far)}` })
        const children = [score]
        const turn = this.turn && this.turn.pairId === pair.id ? this.turn : null
        const me = network.playerId

        if (pair.over) {
            children.push(el('p', { className: 'muted', text: `${network.nameOf(pair.winnerId)} won this game.` }))
        } else if (turn && pair === this.myPair && !turn.chosen) {
            const mine = pair.marbles[me]
            const amount = Math.min(turn.amount || 1, mine)
            const stepper = (onChange) => {
                const value = el('span', { className: 'stepper__value', text: String(amount) })
                const step = (d) => {
                    turn.amount = Math.max(1, Math.min(mine, amount + d))
                    onChange()
                }
                return el('div', { className: 'stepper' }, [
                    el('button', { className: 'btn btn--ghost btn--small', text: '−', attrs: { 'aria-label': 'Fewer' }, onClick: () => step(-1) }),
                    value,
                    el('button', { className: 'btn btn--ghost btn--small', text: '+', attrs: { 'aria-label': 'More' }, onClick: () => step(1) })
                ])
            }

            if (turn.hiderId === me) {
                children.push(
                    el('p', { text: 'You hide. How many marbles do you hold?' }),
                    stepper(() => this.renderCard()),
                    el('button', { className: 'btn', text: `Hold ${amount}`, onClick: () => this.choose(() => network.sendMarblesHide(amount)) })
                )
            } else {
                children.push(
                    el('p', { text: `You guess. Bet how many, on odd or even?` }),
                    stepper(() => this.renderCard()),
                    el('div', { className: 'btn-row' }, [
                        el('button', { className: 'btn', text: 'Odd', onClick: () => this.choose(() => network.sendMarblesGuess(amount, true)) }),
                        el('button', { className: 'btn', text: 'Even', onClick: () => this.choose(() => network.sendMarblesGuess(amount, false)) })
                    ])
                )
            }
        } else if (turn) {
            const waitingFor = turn.chosen && pair === this.myPair ? this.opponentId() : null
            if (waitingFor) {
                children.push(el('p', {
                    className: 'muted',
                    text: turn.opponentChosen ? 'Both chosen…' : `Waiting for ${network.nameOf(waitingFor)}…`
                }))
            } else {
                children.push(el('p', { className: 'muted', text: `${network.nameOf(turn.hiderId)} hides, ${network.nameOf(turn.guesserId)} guesses.` }))
            }
        }
        this.card.replaceChildren(...children)
    }

    choose(send) {
        if (!this.turn || this.turn.chosen) return
        this.turn.chosen = true
        send()
        playSound('click')
        this.renderCard()
    }

    refreshList() {
        const { network } = this.game
        const rows = [...this.pairs.values()].map(pair => {
            const [a, b] = pair.players
            const state = pair.over ? 'out' : pair === this.shownPair ? 'active' : ''
            return el('li', { attrs: { 'data-state': state } }, [
                el('span', { className: 'side-list__name', text: `${network.nameOf(a)} v ${network.nameOf(b)}` }),
                el('span', { text: pair.over ? `${network.nameOf(pair.winnerId)} ✓` : `${pair.marbles[a]}–${pair.marbles[b]}` })
            ])
        })
        if (this.bye) {
            rows.push(el('li', { attrs: { 'data-state': 'safe' } }, [
                el('span', { className: 'side-list__name', text: network.nameOf(this.bye) }),
                el('span', { text: 'bye' })
            ]))
        }
        this.pairList.replaceChildren(...rows)

        const players = [...this.pairs.values()].length * 2 + (this.bye ? 1 : 0)
        const out = [...this.pairs.values()].filter(p => p.over).length
        this.hud.setPlayers(players - out, players)
    }

    // ========== SERVER EVENTS ==========

    listenToServer() {
        const { network } = this.game
        const me = network.playerId

        this.listen('marbles-turn', (data) => {
            const pair = this.pairs.get(data.pairId)
            if (!pair) return
            pair.marbles = data.marbles
            if (pair !== this.shownPair) {
                this.refreshList()
                return
            }
            this.turn = { ...data, chosen: false, opponentChosen: false, amount: 1 }
            this.hud.setTimer(data.turnMs)
            if (pair === this.myPair) {
                this.hud.setStatus(data.hiderId === me ? 'Your turn to hide.' : 'Your turn to guess.')
                playSound('turn')
            }
            this.renderCard()
        })

        this.listen('marbles-chosen', ({ pairId, playerId }) => {
            if (!this.turn || this.turn.pairId !== pairId) return
            if (playerId !== me) this.turn.opponentChosen = true
            this.renderCard()
        })

        this.listen('marbles-result', (data) => {
            const pair = this.pairs.get(data.pairId)
            if (!pair) return
            pair.marbles = data.marbles
            this.refreshList()
            if (pair !== this.shownPair) return

            this.turn = null
            this.hud.setTimer(null)
            this.moveMarbles(pair)
            this.renderCard()
            playSound('marbles', data.transfer)

            const parity = data.hidden % 2 === 1 ? 'odd' : 'even'
            const hider = network.nameOf(data.hiderId)
            const guesser = network.nameOf(data.guesserId)
            const marbles = plural(data.transfer, 'marble')
            const late = data.timedOut.length ? `${data.timedOut.map(id => network.nameOf(id)).join(' and ')} ran out of time, so it was picked at random. ` : ''
            const verb = (word) => (guesser === 'You' ? word : `${word}s`)
            let text = `${hider} held ${data.hidden}: ${parity}. ${guesser} said ${data.odd ? 'odd' : 'even'} and `
            text += data.correct ? `${verb('win')} ${marbles}.` : `${verb('lose')} ${marbles}.`

            const iGained = (data.correct && data.guesserId === me) || (!data.correct && data.hiderId === me)
            const involved = data.hiderId === me || data.guesserId === me
            this.hud.setStatus(late + text, involved ? (iGained ? 'good' : 'bad') : undefined)
        })

        this.listen('marbles-pair-over', ({ pairId, winnerId, loserId, reason }) => {
            const pair = this.pairs.get(pairId)
            if (!pair) return
            pair.over = true
            pair.winnerId = winnerId
            this.refreshList()

            if (pair === this.myPair) {
                this.turn = null
                this.hud.setTimer(null)
                const why = { left: `${network.nameOf(loserId)} left.`, time: 'Time is up.' }[reason] || ''
                this.hud.setStatus(winnerId === me
                    ? `${why} You win this game!`.trim()
                    : `${why} You're out of marbles.`.trim(), winnerId === me ? 'good' : 'bad')
            }
            if (pair === this.shownPair) this.renderCard()

            // Spectators move on to a game still being played
            if (pair === this.shownPair && pair !== this.myPair) {
                const next = [...this.pairs.values()].find(p => !p.over)
                if (next) this.later(() => {
                    this.turn = null
                    this.showPair(next)
                    this.renderCard()
                    this.refreshList()
                }, 2500)
            }
        })
    }

    // ========== EVERY FRAME ==========

    update(deltaTime) {
        if (!this.people) return
        updateMoves(this.marbleMeshes, deltaTime)
        this.people.forEach(person => animateMultiplayerPlayer(person, deltaTime, false))
    }

    exit() {
        this.hud.remove()
        this.marbleMeshes.forEach(clearMoves)
        this.people = null
        super.exit()
    }
}
