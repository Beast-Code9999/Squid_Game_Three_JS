// client/src/levels/LevelManager.js

/** Runs one level at a time and switches between them. */
export class LevelManager {
    constructor() {
        this.levels = new Map()
        this.current = null
        this.currentName = null
    }

    register(name, level) {
        this.levels.set(name, level)
    }

    switchTo(name) {
        const next = this.levels.get(name)
        if (!next) throw new Error(`Unknown level: ${name}`)
        if (next === this.current) return

        if (this.current) {
            this.current.active = false
            this.current.exit()
        }
        this.current = next
        this.currentName = name
        next.active = true
        // enter() may be async (e.g. waiting for an instructions screen);
        // levels check this.active after awaiting in case we switched away
        next.enter()
    }

    update(deltaTime, now) {
        if (this.current) {
            this.current.update(deltaTime, now)
        }
    }
}
