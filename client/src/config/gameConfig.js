// src/config/gameConfig.js
export const GameConfig = {
    field: {
        width: 100,       // new width of playground
        depth: 300        // new depth of playground
    },
    player: {
        startZRatio: 0.5  // relative start position along depth (0 = start edge, 1 = far edge)
    },
    doll: {
        zRatio: 0.225     // relative position along depth
    },
    finishLine: {
        zRatio: 0.175,    // relative position along depth
        zOffset: -40
    },
    timer: {
        zRatio: 0.275     // relative position along depth
    },
    rlgl: {
        // Keep in sync with RLGL_DURATION_MS in server/server.js
        durationSeconds: 45
    }
}
