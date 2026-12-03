// client/src/game/tugofwar/TugPlayer.js
import * as THREE from 'three'
import { BotModel } from '../botModel.js'

// The character model, scaled up so the players read well from the
// Tug of War camera
const MODEL_SCALE = 2.5
// The group sits at the rope's height; the model's feet go on the platform
const FEET_BELOW_ROPE = 2

function createTugPlayer(color, name, side) {
    const group = new THREE.Group()

    BotModel(color, (loaded) => {
        loaded.scale.setScalar(MODEL_SCALE)
        loaded.position.y = -FEET_BELOW_ROPE
        // The model faces +Z; turn each player to face the rope in the middle
        loaded.rotation.y = side === 'left' ? Math.PI / 2 : -Math.PI / 2
        group.add(loaded)
    })

    group.userData = {
        name,
        color,
        side,
        pullAmount: 0,
        animationTime: 0,
        isWinning: false,
        baseY: 43 // Set default baseY immediately
    }

    return group
}

function animateTugPlayer(player, deltaTime, pullStrength = 0) {
    if (!player || !player.userData) return // Safety check
    player.userData.animationTime += deltaTime * 3
    
    // Base pulling animation - lean back
    const baseLean = player.userData.side === 'left' ? -0.2 : 0.2
    
    // Add dynamic lean based on who's winning
    const dynamicLean = pullStrength * 0.3
    
    const pullAngle = Math.sin(player.userData.animationTime) * 0.08
    player.rotation.z = baseLean + dynamicLean + pullAngle
    
    // Bob up and down slightly while pulling - with safe fallback
    const baseY = player.userData.baseY !== undefined ? player.userData.baseY : 43
    player.position.y = baseY + Math.abs(Math.sin(player.userData.animationTime * 1.5)) * 0.15
}

export { createTugPlayer, animateTugPlayer }