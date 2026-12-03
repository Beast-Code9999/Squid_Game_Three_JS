// Run with: cd shared && npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RLGL_RULES, buildRLGLSchedule, getLightAt, createRng } from './rlgl.js'

test('the same seed always builds the same timeline', () => {
    assert.deepEqual(buildRLGLSchedule(1234), buildRLGLSchedule(1234))
})

test('different seeds build different timelines', () => {
    assert.notDeepEqual(buildRLGLSchedule(1), buildRLGLSchedule(2))
})

test('rng gives numbers in [0, 1)', () => {
    const random = createRng(42)
    for (let i = 0; i < 1000; i++) {
        const n = random()
        assert.ok(n >= 0 && n < 1)
    }
})

test('timeline alternates green and red with no gaps and covers the whole match', () => {
    const schedule = buildRLGLSchedule(99)
    assert.equal(schedule[0].phase, 'greenLight')
    assert.equal(schedule[0].start, 0)
    for (let i = 1; i < schedule.length; i++) {
        assert.notEqual(schedule[i].phase, schedule[i - 1].phase)
        assert.equal(schedule[i].start, schedule[i - 1].end)
    }
    assert.ok(schedule.at(-1).end >= RLGL_RULES.durationMs)
})

test('matches the original timings: first song at 0.8x, then 1.3x faster each round', () => {
    const [green1, red1, green2] = buildRLGLSchedule(7)
    assert.equal(green1.songStart, RLGL_RULES.firstSongDelayMs)
    assert.equal(green1.songRate, 0.8)
    assert.equal(green1.end, 50 + 4702 / 0.8)
    assert.equal(red1.end - red1.start, 2900)
    assert.ok(Math.abs(green2.songRate - 0.8 * 1.3) < 1e-9)
    const wait = green2.songStart - green2.start
    assert.ok(wait >= 1350 && wait < 1850, `wait was ${wait}`)
})

test('song rate and red light length stay within their limits in long matches', () => {
    const rules = { ...RLGL_RULES, durationMs: 10 * 60 * 1000 }
    for (const s of buildRLGLSchedule(5, rules)) {
        if (s.phase === 'greenLight') {
            assert.ok(s.songRate <= rules.maxSongRate)
        } else {
            assert.ok(s.end - s.start >= rules.minRedLightMs)
        }
    }
})

test('getLightAt: waiting before start and ended after time is up', () => {
    const schedule = buildRLGLSchedule(3)
    assert.equal(getLightAt(schedule, -1).phase, 'waiting')
    assert.equal(getLightAt(schedule, RLGL_RULES.durationMs).phase, 'ended')
})

test('getLightAt: first green light has no turn', () => {
    const light = getLightAt(buildRLGLSchedule(3), 10)
    assert.equal(light.phase, 'greenLight')
    assert.equal(light.turning, false)
    assert.equal(light.watching, false)
})

test('getLightAt: moving is safe while the doll turns, then it watches', () => {
    const schedule = buildRLGLSchedule(3)
    const red = schedule[1]

    const turning = getLightAt(schedule, red.start + 100)
    assert.equal(turning.phase, 'redLight')
    assert.equal(turning.turning, true)
    assert.equal(turning.watching, false)

    const watching = getLightAt(schedule, red.start + RLGL_RULES.turnDurationMs + 1)
    assert.equal(watching.turning, false)
    assert.equal(watching.watching, true)
})

test('getLightAt: doll turns back at the start of later green lights', () => {
    const schedule = buildRLGLSchedule(3)
    const green2 = schedule[2]
    const light = getLightAt(schedule, green2.start + 100)
    assert.equal(light.phase, 'greenLight')
    assert.equal(light.turning, true)
    assert.equal(light.watching, false)
})
