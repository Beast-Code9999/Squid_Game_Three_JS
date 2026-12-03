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
import { CandyLevel } from './levels/CandyLevel.js'
import { MarblesLevel } from './levels/MarblesLevel.js'
import { StonesLevel } from './levels/StonesLevel.js'
import { showRoundIntro } from './ui/RoundIntro.js'
import { showMatchResult } from './ui/EndGameUI.js'
import { playSound } from './core/sfx.js'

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
const game = { scene, camera, renderer, network, levels }

// One level per round, by the ids in shared/rounds.js. The match starts in
// Red Light, Green Light, which also holds the menu and lobby.
levels.register('rlgl', new RLGLLevel(game))
levels.register('candy', new CandyLevel(game))
levels.register('marbles', new MarblesLevel(game))
levels.register('stones', new StonesLevel(game))
levels.register('tug', new TugOfWarLevel(game))
levels.switchTo('rlgl')

// The server announces each round; everyone, including players who are out,
// moves to it and watches
let intro = null
network.on('round-intro', (data) => {
    levels.switchTo(data.round, data)
    intro?.remove()
    intro = showRoundIntro(data, { spectating: network.eliminated })
    playSound('round')
})

network.on('local-eliminated', () => playSound('eliminated'))

network.on('game-over', (data) => {
    intro?.remove()
    if (data.winners?.some(w => w.id === network.playerId)) playSound('win')
    if (levels.current?.handleGameOver(data)) return
    showMatchResult(data, network.playerId)
})

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
})

// Dev-only shortcuts to look at a level without a match:
// Shift+T Tug of War, Shift+C candy, Shift+M marbles, Shift+B bridge
if (import.meta.env.DEV) {
    // For poking at the game from the console and from browser tests
    window.__game = game

    const shortcuts = { T: 'tug', C: 'candy', M: 'marbles', B: 'stones' }
    window.addEventListener('keydown', (e) => {
        if (shortcuts[e.key] && !(e.target instanceof HTMLInputElement)) levels.switchTo(shortcuts[e.key])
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
