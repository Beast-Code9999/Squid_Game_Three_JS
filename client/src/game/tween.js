// client/src/game/tween.js
// Queued moves for 3D objects: walk, hop and fall animations.
import * as THREE from 'three'

/**
 * Queues a move to `to` (a Vector3) over `seconds`.
 * arc: height of a hop at its midpoint. ease: 'inOut' | 'in' | 'linear'.
 * onDone runs when the move ends.
 */
export function queueMove(object, to, { seconds = 0.5, arc = 0, ease = 'inOut', onDone } = {}) {
    const queue = object.userData.moves || (object.userData.moves = [])
    queue.push({ to: to.clone(), seconds: Math.max(seconds, 0.001), arc, ease, onDone, from: null, t: 0 })
}

export function clearMoves(object) {
    object.userData.moves = []
}

export function isMoving(object) {
    return Boolean(object.userData.moves && object.userData.moves.length)
}

const EASE = {
    linear: (f) => f,
    in: (f) => f * f,
    inOut: (f) => (f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2)
}

const lookTarget = new THREE.Vector3()

/** Advances every queued move on these objects */
export function updateMoves(objects, deltaTime) {
    for (const object of objects) {
        const queue = object.userData.moves
        if (!queue || queue.length === 0) continue

        const move = queue[0]
        if (!move.from) {
            move.from = object.position.clone()
            // Face where we're going (models face -Z at rotation 0)
            const dx = move.to.x - move.from.x
            const dz = move.to.z - move.from.z
            if (Math.hypot(dx, dz) > 0.01) {
                lookTarget.set(dx, 0, dz)
                object.rotation.y = Math.atan2(-lookTarget.x, -lookTarget.z)
            }
        }

        move.t += deltaTime
        const f = Math.min(move.t / move.seconds, 1)
        const e = EASE[move.ease](f)
        object.position.lerpVectors(move.from, move.to, e)
        object.position.y += move.arc * 4 * f * (1 - f)

        if (f >= 1) {
            queue.shift()
            move.onDone?.()
        }
    }
}
