// shared/config.js
// Field layout and player limits, used by both the client and the server.

export const GameConfig = {
    field: {
        width: 100,
        depth: 300
    },
    player: {
        startZRatio: 0.5,       // relative start position along depth (0 = start edge, 1 = far edge)
        speed: 70.5,            // units per second
        sprintMultiplier: 1.2
    },
    doll: {
        zRatio: 0.225           // relative position along depth
    },
    finishLine: {
        zRatio: 0.175,          // relative position along depth
        zOffset: -40
    },
    timer: {
        zRatio: 0.275           // relative position along depth
    }
}

// Z of the finish line. Players run towards negative Z.
export const FINISH_Z =
    -GameConfig.field.depth * GameConfig.finishLine.zRatio + GameConfig.finishLine.zOffset

// How far past the line a player must be to count as finished
export const FINISH_BUFFER = 1.5

export const PLAYER_START_Z =
    GameConfig.field.depth * GameConfig.player.startZRatio - 5

export const PLAYER_MAX_SPEED =
    GameConfig.player.speed * GameConfig.player.sprintMultiplier

// Players line up side by side on the start line, from the middle outwards,
// so nobody starts inside anyone else
const START_SPACING = 2.5

/** x on the start line for a player's slot (0, 1, 2, ...) */
export function startX(slot) {
    const side = slot % 2 === 0 ? 1 : -1
    return side * Math.ceil(slot / 2) * START_SPACING
}

/** The lowest slot not taken by any of these players */
export function freeSlot(players) {
    const taken = new Set([...players].map(p => p.slot))
    let slot = 0
    while (taken.has(slot)) slot++
    return slot
}
