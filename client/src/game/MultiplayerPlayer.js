// client/src/game/MultiplayerPlayer.js
// Another player in the match: the character model plus a name tag
import * as THREE from 'three'
import { BotModel } from './botModel.js'

// Outfit colours for other players; chosen from the player id so each
// player keeps the same colour for the whole match
const PLAYER_COLORS = [0x4ecdc4, 0xff6b6b, 0xffe66d, 0x95e1d3, 0xaa96da, 0x6a89cc, 0xff9ff3, 0xf8a5c2]

const MODEL_HEIGHT = 1.92
const BOB_SPEED = 16
const BOB_HEIGHT = 0.12

function colorFor(id) {
    let hash = 0
    for (const char of String(id)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
    return PLAYER_COLORS[hash % PLAYER_COLORS.length]
}

function MultiplayerPlayer(name, id = name) {
    const player = new THREE.Group()
    player.userData.animationTime = 0

    BotModel(colorFor(id), (loaded) => {
        // The model faces +Z; players face -Z at rotation 0
        loaded.rotation.y = Math.PI
        player.add(loaded)
        player.userData.model = loaded
    })

    const label = createNameLabel(name)
    label.position.y = MODEL_HEIGHT + 0.45
    player.add(label)

    return player
}

/** Running bob while the player is moving */
function animateMultiplayerPlayer(player, deltaTime, isMoving) {
    const model = player.userData.model
    if (!model) return

    if (isMoving) {
        player.userData.animationTime += deltaTime * BOB_SPEED
        model.position.y = Math.abs(Math.sin(player.userData.animationTime)) * BOB_HEIGHT
    } else {
        model.position.y *= 0.8
    }
}

function createNameLabel(name) {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 128
    const context = canvas.getContext('2d')

    context.font = 'bold 56px system-ui, Arial, sans-serif'
    const textWidth = Math.min(context.measureText(name).width, canvas.width - 48)
    const boxWidth = textWidth + 48

    // Dark rounded background so the name reads against sky and sand
    context.fillStyle = 'rgba(0, 0, 0, 0.55)'
    context.beginPath()
    context.roundRect((canvas.width - boxWidth) / 2, 20, boxWidth, 88, 44)
    context.fill()

    context.fillStyle = '#ffffff'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(name, canvas.width / 2, 66, canvas.width - 48)

    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    // Same size on screen at any distance, so real players stay easy to
    // spot among the bots (scale is a fraction of the screen height)
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: texture,
        depthWrite: false,
        sizeAttenuation: false
    }))
    sprite.scale.set(0.2, 0.05, 1)
    return sprite
}

export { MultiplayerPlayer, animateMultiplayerPlayer }
