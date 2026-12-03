import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ROUND_ORDER, parseRoundOrder } from './rounds.js'
import { CANDY_RULES, CANDY_SHAPES, shapeOutline, createCarving, addSample, carvedFraction } from './candy.js'
import { resolveTurn, isValidHide, isValidGuess, pairUp } from './marbles.js'
import { rowCount, buildBridge } from './stones.js'
import { createRng, shuffle } from './random.js'

test('round order can be overridden, ignoring unknown names', () => {
    assert.deepEqual(parseRoundOrder(''), ROUND_ORDER)
    assert.deepEqual(parseRoundOrder('candy, nope ,tug'), ['candy', 'tug'])
    assert.deepEqual(parseRoundOrder('nope'), ROUND_ORDER)
})

test('shuffle keeps every item and is repeatable with a seed', () => {
    const items = [1, 2, 3, 4, 5, 6]
    const a = shuffle(items, createRng(7))
    assert.deepEqual([...a].sort(), items)
    assert.deepEqual(shuffle(items, createRng(7)), a)
    assert.deepEqual(items, [1, 2, 3, 4, 5, 6])
})

// ---------- Candy ----------

// Traces the outline at a steady speed, `laps` times round
function trace(shapeId, { speed = 0.5, stepMs = 16, offset = 0, laps = 1.05 } = {}) {
    const outline = shapeOutline(shapeId)
    const samples = []
    let t = 0
    const total = outline.length * laps
    let position = 0 // in notches, may be fractional
    const notchLength = perimeter(outline) / outline.length
    while (position < total) {
        const i = Math.floor(position) % outline.length
        const j = (i + 1) % outline.length
        const f = position - Math.floor(position)
        const x = outline[i][0] + (outline[j][0] - outline[i][0]) * f
        const y = outline[i][1] + (outline[j][1] - outline[i][1]) * f + offset
        samples.push({ x, y, t, down: true })
        t += stepMs
        position += (speed * stepMs / 1000) / notchLength
    }
    return samples
}

function perimeter(outline) {
    return outline.reduce((sum, p, i) => {
        const q = outline[(i + 1) % outline.length]
        return sum + Math.hypot(q[0] - p[0], q[1] - p[1])
    }, 0)
}

test('outlines are evenly spaced and inside the disc', () => {
    for (const shape of CANDY_SHAPES) {
        const outline = shapeOutline(shape)
        assert.equal(outline.length, CANDY_RULES.notches)
        for (const [x, y] of outline) assert.ok(Math.hypot(x, y) < 0.9, `${shape} fits`)
        const gaps = outline.map((p, i) => {
            const q = outline[(i + 1) % outline.length]
            return Math.hypot(q[0] - p[0], q[1] - p[1])
        })
        assert.ok(Math.max(...gaps) < CANDY_RULES.carveRadius, `${shape} has no gaps wider than the needle`)
    }
})

test('tracing every shape carefully carves it out', () => {
    for (const shape of CANDY_SHAPES) {
        const carving = createCarving(shape)
        for (const sample of trace(shape)) addSample(carving, sample)
        assert.equal(carving.status, 'done', shape)
        assert.ok(carving.crack < 0.2, `${shape} barely cracked`)
    }
})

test('tracing too fast cracks the candy', () => {
    const carving = createCarving('circle')
    for (const sample of trace('circle', { speed: 3 })) addSample(carving, sample)
    assert.equal(carving.status, 'broken')
})

test('scratching across the candy cracks it', () => {
    const carving = createCarving('star')
    addSample(carving, { x: -0.8, y: 0, t: 0, down: true })
    addSample(carving, { x: 0.8, y: 0.05, t: 2000, down: true })
    assert.equal(carving.status, 'broken')
})

test('moving with the needle up does nothing', () => {
    const carving = createCarving('circle')
    for (const sample of trace('circle', { speed: 5 })) addSample(carving, { ...sample, down: false })
    assert.equal(carving.status, 'carving')
    assert.equal(carving.crack, 0)
    assert.equal(carvedFraction(carving), 0)
})

test('samples out of time order are ignored', () => {
    const carving = createCarving('circle')
    addSample(carving, { x: 0, y: 0.55, t: 100, down: true })
    addSample(carving, { x: 0.3, y: 0.46, t: 50, down: true })
    assert.equal(carving.samples, 1)
})

// ---------- Marbles ----------

test('a right guess wins the bet from the hider', () => {
    assert.deepEqual(resolveTurn({ hidden: 3, bet: 4, odd: true }, 10, 10),
        { correct: true, transfer: 4, hider: 6, guesser: 14 })
})

test('a wrong guess pays the bet to the hider', () => {
    assert.deepEqual(resolveTurn({ hidden: 2, bet: 4, odd: true }, 10, 10),
        { correct: false, transfer: 4, hider: 14, guesser: 6 })
})

test('the bet is capped at what the loser has', () => {
    assert.equal(resolveTurn({ hidden: 1, bet: 9, odd: true }, 2, 18).transfer, 2)
    assert.equal(resolveTurn({ hidden: 1, bet: 3, odd: false }, 17, 3).guesser, 0)
})

test('choices must be within the marbles you have', () => {
    assert.ok(isValidHide(1, 1))
    assert.ok(!isValidHide(0, 5))
    assert.ok(!isValidHide(6, 5))
    assert.ok(!isValidHide(2.5, 5))
    assert.ok(isValidGuess(5, false, 5))
    assert.ok(!isValidGuess(6, true, 5))
    assert.ok(!isValidGuess(2, 'odd', 5))
})

test('players pair up, with a bye for an odd number', () => {
    assert.deepEqual(pairUp(['a', 'b', 'c', 'd']), { pairs: [['a', 'b'], ['c', 'd']], bye: null })
    assert.deepEqual(pairUp(['a', 'b', 'c']), { pairs: [['a', 'b']], bye: 'c' })
})

// ---------- Stepping stones ----------

test('the bridge always leaves at least one player standing', () => {
    assert.equal(rowCount(2), 1)
    assert.equal(rowCount(5), 4)
    assert.equal(rowCount(50), 12)
    const bridge = buildBridge(6, createRng(1))
    assert.equal(bridge.length, 6)
    assert.ok(bridge.every(side => side === 0 || side === 1))
})

// ---------- Start line ----------

test('players get their own spot on the start line', async () => {
    const { startX, freeSlot } = await import('./config.js')
    const xs = Array.from({ length: 20 }, (_, slot) => startX(slot))
    assert.equal(new Set(xs).size, 20)
    assert.ok(xs.every(x => Math.abs(x) < 45), 'everyone fits between the walls')
    assert.equal(freeSlot([{ slot: 0 }, { slot: 2 }]), 1)
    assert.equal(freeSlot([]), 0)
})
