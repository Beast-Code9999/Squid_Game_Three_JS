// client/src/main.js
// Startup and the frame loop. Each game mode lives in src/levels/.
import './style.css'
import { scene } from './core/scene.js'
import { Renderer } from './core/renderer.js'
import { Camera } from './core/camera.js'
import { addLights } from './core/lighting.js'
import { setupControls } from './core/controls.js'
import { NetworkManager } from './networking/NetworkManager.js'
import { watchConnection } from './ui/ConnectionOverlay.js'
import { LevelManager } from './levels/LevelManager.js'
import { RLGLLevel } from './levels/RLGLLevel.js'
import { TugOfWarLevel } from './levels/TugOfWarLevel.js'

// Longest frame step we simulate. Big enough that slow machines (down to
// 10 FPS) still move at full speed; small enough that coming back to a
// background tab doesn't apply seconds of movement in one frame.
const MAX_DELTA_TIME = 0.1

const camera = Camera()
const renderer = Renderer()
addLights(scene)
setupControls()

// Connect straight away: the free server tier can take a while to wake up,
// so this starts while the player is still on the main menu
const network = new NetworkManager()
network.connect()
watchConnection(network)

// Everything levels share
const levels = new LevelManager()
const game = { scene, camera, network, levels }

levels.register('rlgl', new RLGLLevel(game))
levels.register('tug', new TugOfWarLevel(game))
levels.switchTo('rlgl')

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
})

// Dev-only shortcut: Shift+T skips straight to Tug of War
if (import.meta.env.DEV) {
    window.addEventListener('keydown', (e) => {
        if (e.key === 'T') levels.switchTo('tug')
    })
}

let previousTime = performance.now()

function animate() {
    requestAnimationFrame(animate)

    const now = performance.now()
    const deltaTime = Math.min((now - previousTime) / 1000, MAX_DELTA_TIME)
    previousTime = now

    levels.update(deltaTime, now)
    renderer.render(scene, camera)
}

animate()
