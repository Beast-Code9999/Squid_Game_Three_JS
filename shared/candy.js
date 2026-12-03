// shared/candy.js
// Candy Carving rules, shared by the client and the server.
//
// Each player gets a thin candy disc with a shape pressed into it and must
// carve the shape out with a needle before time runs out. The disc is in
// unit coordinates: centre (0, 0), radius 1, y up.
//
// The pointer is fed in as samples { x, y, t, down } (t in ms since the
// round started). The client runs this for instant feedback and sends its
// samples to the server, which replays them through the same code to decide
// who finished and whose candy cracked.

export const CANDY_RULES = {
    durationMs: 75000,

    // Points around the outline that must be carved
    notches: 160,
    // Carving reaches notches this close to the needle's path
    carveRadius: 0.07,
    // Dragging the needle further than this from the outline damages the candy
    strayDistance: 0.1,
    // Damage per unit dragged off the outline (1 = cracked)
    strayDamage: 2.5,
    // Carving faster than this (units per second) presses too hard
    maxSpeed: 1.0,
    // Damage per second at twice maxSpeed
    speedDamage: 1.2,
    // Once this much is carved, the rest of the shape pops out
    finishAt: 0.96,

    // Limits on what a client may send
    maxSamples: 20000,
    maxSamplesPerMessage: 200
}

export const CANDY_SHAPES = ['circle', 'triangle', 'star', 'heart']

// Corner points (or curve samples) of each shape, before resampling
const SHAPE_POINTS = {
    circle: () => polygon(96, () => 0.55),
    triangle: () => polygon(3, () => 0.66),
    star: () => polygon(10, (i) => (i % 2 === 0 ? 0.68 : 0.3)),
    heart: () => {
        const points = []
        for (let i = 0; i < 120; i++) {
            const t = (i / 120) * Math.PI * 2
            const x = 16 * Math.sin(t) ** 3
            const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
            points.push([x * 0.038, (y + 2.5) * 0.038])
        }
        return points
    }
}

// A regular polygon with its first point at the top
function polygon(corners, radiusAt) {
    const points = []
    for (let i = 0; i < corners; i++) {
        const angle = Math.PI / 2 + (i / corners) * Math.PI * 2
        const r = radiusAt(i)
        points.push([Math.cos(angle) * r, Math.sin(angle) * r])
    }
    return points
}

const outlineCache = new Map()

/** The shape's closed outline as `count` evenly spaced [x, y] points */
export function shapeOutline(shapeId, count = CANDY_RULES.notches) {
    const key = `${shapeId}:${count}`
    if (outlineCache.has(key)) return outlineCache.get(key)

    const make = SHAPE_POINTS[shapeId]
    if (!make) throw new Error(`Unknown shape: ${shapeId}`)
    const corners = make()

    // Walk the closed outline, dropping a point every perimeter / count
    const lengths = corners.map((p, i) => {
        const q = corners[(i + 1) % corners.length]
        return Math.hypot(q[0] - p[0], q[1] - p[1])
    })
    const perimeter = lengths.reduce((a, b) => a + b, 0)
    const step = perimeter / count

    const outline = []
    let edge = 0
    let walked = 0 // length of the edges before `edge`
    for (let i = 0; i < count; i++) {
        const target = i * step
        while (walked + lengths[edge] < target) {
            walked += lengths[edge]
            edge++
        }
        const p = corners[edge]
        const q = corners[(edge + 1) % corners.length]
        const f = lengths[edge] > 0 ? (target - walked) / lengths[edge] : 0
        outline.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f])
    }

    outlineCache.set(key, outline)
    return outline
}

function distanceToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax
    const dy = by - ay
    const lengthSq = dx * dx + dy * dy
    const t = lengthSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq)) : 0
    return Math.hypot(px - (ax + dx * t), py - (ay + dy * t))
}

/** Shortest distance from a point to the shape's outline */
export function distanceToOutline(outline, x, y) {
    let best = Infinity
    for (let i = 0; i < outline.length; i++) {
        const a = outline[i]
        const b = outline[(i + 1) % outline.length]
        best = Math.min(best, distanceToSegment(x, y, a[0], a[1], b[0], b[1]))
    }
    return best
}

/** A fresh candy for one player */
export function createCarving(shapeId, rules = CANDY_RULES) {
    return {
        shapeId,
        outline: shapeOutline(shapeId, rules.notches),
        carved: new Array(rules.notches).fill(false),
        carvedCount: 0,
        crack: 0,             // 0 = whole, 1 = cracked
        status: 'carving',    // 'carving' | 'done' | 'broken'
        samples: 0,
        lastT: -Infinity,
        needle: null          // last sample while the needle was down
    }
}

/** Fraction of the outline carved, 0 to 1 */
export function carvedFraction(carving) {
    return carving.carvedCount / carving.carved.length
}

/**
 * Feeds one pointer sample into the carving and returns its status.
 * Samples out of time order, or after the candy is finished, are ignored.
 */
export function addSample(carving, sample, rules = CANDY_RULES) {
    if (carving.status !== 'carving') return carving.status

    const { x, y, t, down } = sample
    if (![x, y, t].every(Number.isFinite) || t < carving.lastT) return carving.status
    carving.lastT = t
    carving.samples++

    const previous = carving.needle
    carving.needle = down ? { x, y, t } : null
    if (!down || !previous) return carving.status

    const length = Math.hypot(x - previous.x, y - previous.y)
    const seconds = Math.max(t - previous.t, 1) / 1000

    if (distanceToOutline(carving.outline, x, y) > rules.strayDistance) {
        // Scratching across the candy
        carving.crack += length * rules.strayDamage
    } else {
        const speed = length / seconds
        if (speed > rules.maxSpeed) {
            // Pressing too hard. Long pauses between samples don't count
            // as a long burst of speed.
            carving.crack += (speed / rules.maxSpeed - 1) * Math.min(seconds, 0.25) * rules.speedDamage
        }
        carveAlong(carving, previous, { x, y }, rules)
    }

    if (carving.crack >= 1) {
        carving.crack = 1
        carving.status = 'broken'
    } else if (carvedFraction(carving) >= rules.finishAt) {
        carving.carved.fill(true)
        carving.carvedCount = carving.carved.length
        carving.status = 'done'
    }
    return carving.status
}

function carveAlong(carving, from, to, rules) {
    carving.outline.forEach(([nx, ny], i) => {
        if (carving.carved[i]) return
        if (distanceToSegment(nx, ny, from.x, from.y, to.x, to.y) <= rules.carveRadius) {
            carving.carved[i] = true
            carving.carvedCount++
        }
    })
}
