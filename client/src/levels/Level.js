// client/src/levels/Level.js

/**
 * Base class for a level (a game mode such as Red Light Green Light).
 *
 * The LevelManager calls enter() when the level starts, update() every
 * frame, and exit() when switching away. Use the helpers below for anything
 * that must be undone on exit, and exit() cleans it up for you:
 *   this.add(object)            adds a 3D object to the scene
 *   this.listen(event, handler) listens to a network event
 *   this.later(fn, ms)          runs fn after a delay, cancelled on exit
 *
 * game holds what levels share: { scene, camera, network, levels }.
 */
export class Level {
    constructor(game) {
        this.game = game
        this.active = false
        this._objects = []
        this._unsubscribers = []
        this._timers = []
    }

    // data: the round-intro event when the server starts this round
    enter(data) {}

    // The match is over. Return true if the level shows the result itself.
    handleGameOver(data) { return false }

    // deltaTime is in seconds; now is performance.now()
    update(deltaTime, now) {}

    exit() {
        this._unsubscribers.forEach(unsubscribe => unsubscribe())
        this._timers.forEach(timer => clearTimeout(timer))
        this._objects.forEach(object => object.removeFromParent())
        this._unsubscribers = []
        this._timers = []
        this._objects = []
    }

    add(object) {
        this.game.scene.add(object)
        this._objects.push(object)
        return object
    }

    listen(event, handler) {
        this._unsubscribers.push(this.game.network.on(event, handler))
    }

    later(fn, ms) {
        const timer = setTimeout(() => {
            this._timers = this._timers.filter(t => t !== timer)
            fn()
        }, ms)
        this._timers.push(timer)
    }
}
