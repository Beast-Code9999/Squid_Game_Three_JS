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
