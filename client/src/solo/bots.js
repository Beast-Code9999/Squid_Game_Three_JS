// client/src/solo/bots.js
// Computer players for single player. A bot hears the same events a player's
// browser would and answers with the same messages, so the match rules
// (including the red-light checks) treat it like anyone else.
//
// Each bot has a skill from 0 to 1: better bots move faster, react sooner,
// carve more carefully and type faster, but every bot can make mistakes.
import { RLGL_RULES, buildRLGLSchedule, getLightAt } from '@shared/rlgl.js'
import { FINISH_Z, PLAYER_START_Z } from '@shared/config.js'
import { shapeOutline } from '@shared/candy.js'
import { tugOfWarParagraphs } from '../game/tugofwar/paragraphs.js'

const TICK_MS = 100

const between = (min, max) => min + Math.random() * (max - min)
const randomInt = (min, max) => Math.floor(between(min, max + 1))

export function createBot({ id, send, startX = 0 }) {
    const skill = Math.random()
    const timers = new Set()
    let out = false

    const later = (fn, ms) => {
        const timer = setTimeout(() => {
            timers.delete(timer)
            if (!out) fn()
        }, ms)
        timers.add(timer)
    }
    const every = (fn, ms) => {
        const timer = setInterval(() => {
            if (out) clearInterval(timer)
            else fn(() => { clearInterval(timer); timers.delete(timer) })
        }, ms)
        timers.add(timer)
    }
    const stop = () => {
        out = true
        timers.forEach(timer => { clearTimeout(timer); clearInterval(timer) })
        timers.clear()
    }

    let candyShape = null
    let paragraphIndex = 0

    const handlers = {
        'game-start': ({ seed }) => playRLGL(seed),

        'round-intro': (data) => {
            if (data.round === 'candy') candyShape = data.shapes?.[id]
            if (data.round === 'tug') later(() => send('tug-ready'), between(800, 2500))
        },

        'candy-start': () => playCandy(),

        'marbles-turn': ({ hiderId, guesserId, marbles }) => {
            const mine = marbles[id]
            if (hiderId === id) {
                later(() => send('marbles-hide', { count: randomInt(1, mine) }), between(1500, 5000))
            } else if (guesserId === id) {
                // Careful bots bet small; reckless ones go big
                const share = between(0.15, 0.3 + (1 - skill) * 0.6)
                const bet = Math.max(1, Math.min(mine, Math.round(mine * share)))
                later(() => send('marbles-guess', { bet, odd: Math.random() < 0.5 }), between(1500, 5000))
            }
        },

        'stones-turn': ({ playerId }) => {
            if (playerId !== id) return
            later(() => send('stones-jump', { side: Math.random() < 0.5 ? 0 : 1 }), between(1500, 4000))
        },

        'tug-race-start': (data) => { paragraphIndex = data.paragraphIndex },
        'tug-typing-start': () => playTug(),

        'player-eliminated': (data) => { if (data.id === id) stop() },
        'game-over': stop
    }

    // ---------- Red Light, Green Light ----------

    function playRLGL(seed) {
        const schedule = buildRLGLSchedule(seed, RLGL_RULES)
        const startedAt = performance.now()
        const speed = between(14, 18) + skill * 14              // units per second
        const reactionMs = between(150, 400) + (1 - skill) * 600  // to stop when the song ends
        const blunderChance = 0.03 + (1 - skill) * 0.12          // per red light, to keep moving
        const position = { x: startX, y: 0, z: PLAYER_START_Z }
        const drift = between(-0.15, 0.15)
        let blunderSegment = -1
        let decided = -1
        let last = startedAt

        every((done) => {
            const now = performance.now()
            const seconds = (now - last) / 1000
            last = now
            const light = getLightAt(schedule, now - startedAt, RLGL_RULES)
            if (light.phase === 'ended') return done()

            let moving = light.phase === 'greenLight'
            if (light.phase === 'redLight') {
                if (decided !== light.index) {
                    decided = light.index
                    if (Math.random() < blunderChance) blunderSegment = light.index
                }
                moving = light.msIntoSegment < reactionMs ||
                    (blunderSegment === light.index && light.msIntoSegment < RLGL_RULES.turnDurationMs + 1200)
            }
            if (!moving) return

            position.z = Math.max(FINISH_Z - 3, position.z - speed * seconds)
            position.x = Math.max(-45, Math.min(45, position.x + drift * speed * seconds))
            send('player-move', { position: { ...position }, rotation: { x: 0, y: 0, z: 0 } })

            if (position.z <= FINISH_Z - 3) {
                send('level-complete', { level: 'rlgl' })
                done()
            }
        }, TICK_MS)
    }

    // ---------- Candy carving ----------

    function playCandy() {
        if (!candyShape) return
        const outline = shapeOutline(candyShape)
        const notchLength = perimeter(outline) / outline.length
        const carelessness = 1 - skill
        // Luck matters as much as skill: about a quarter of bots crack
        const speed = 0.65 + carelessness * 0.15 + between(0, 0.4) // units per second
        const wobble = 0.015 + carelessness * 0.02 + between(0, 0.02)
        const stepMs = 40
        const startedAt = performance.now()

        let along = 0 // in notches
        let offset = 0
        let batch = []

        // A moment to line the needle up
        later(() => every((done) => {
            along += (speed * stepMs / 1000) / notchLength
            offset = offset * 0.85 + between(-1, 1) * wobble
            const finished = along >= outline.length * 1.04
            const [x, y] = pointAlong(outline, along, offset)
            batch.push([round4(x), round4(y), Math.round(performance.now() - startedAt), finished ? 0 : 1])

            if (batch.length >= 4 || finished) {
                send('candy-trace', { samples: batch })
                batch = []
            }
            if (finished) done()
        }, stepMs), between(500, 2500))
    }

    // ---------- Tug of War ----------

    function playTug() {
        const paragraph = tugOfWarParagraphs[paragraphIndex] || ''
        const words = paragraph.trim().split(/\s+/).length
        const wpm = between(26, 34) + skill * 30
        const totalMs = (words / wpm) * 60000
        const startedAt = performance.now()

        every((done) => {
            const elapsed = performance.now() - startedAt
            const fraction = Math.min(1, elapsed / totalMs)
            send('typing-progress', {
                wordIndex: Math.floor(fraction * words),
                percentage: Math.round(fraction * 100),
                wpm: Math.round(wpm)
            })
            if (fraction >= 1) {
                send('typing-complete', { time: elapsed / 1000, wpm: Math.round(wpm) })
                done()
            }
        }, 1000)
    }

    return {
        receive(event, data) {
            if (out && event !== 'game-over') return
            handlers[event]?.(data || {})
        }
    }
}

const round4 = (n) => Math.round(n * 10000) / 10000

function perimeter(outline) {
    return outline.reduce((sum, p, i) => {
        const q = outline[(i + 1) % outline.length]
        return sum + Math.hypot(q[0] - p[0], q[1] - p[1])
    }, 0)
}

// The point `along` notches round the outline, pushed `offset` outwards
function pointAlong(outline, along, offset) {
    const i = Math.floor(along) % outline.length
    const j = (i + 1) % outline.length
    const f = along - Math.floor(along)
    const x = outline[i][0] + (outline[j][0] - outline[i][0]) * f
    const y = outline[i][1] + (outline[j][1] - outline[i][1]) * f
    const length = Math.hypot(x, y) || 1
    return [x + (x / length) * offset, y + (y / length) * offset]
}
