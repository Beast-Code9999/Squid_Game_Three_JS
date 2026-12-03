// client/src/core/controls.js - Complete rewrite for FPS controls
import * as THREE from 'three'

// Object to keep track of pressed keys
const keys = {
    w: false,
    a: false,
    s: false,
    d: false,
    shift: false
}

// What mouse look turns. Both null = mouse look off (e.g. Tug of War).
let pitchObject = null // Controls up/down look (the camera)
let yawObject = null   // Controls left/right look (the player)

// Points mouse look at a camera and the player it's attached to,
// or turns it off with setLookTarget(null, null)
function setLookTarget(camera, player) {
    pitchObject = camera
    yawObject = player
    if (!camera && document.pointerLockElement) {
        document.exitPointerLock()
    }
}

// Enable pointer lock (so mouse stays captured in the game window)
function setupPointerLock() {
    const canvas = document.getElementById('game')
    
    // Clicking the canvas captures the mouse, when mouse look is on
    canvas.addEventListener('click', () => {
        if (pitchObject && yawObject) {
            canvas.requestPointerLock()
        }
    })
    
    // Listen for pointer lock changes
    document.addEventListener('pointerlockchange', () => {
        if (document.pointerLockElement === canvas) {
            // If locked, enable mouse movement
            document.addEventListener('mousemove', onMouseMove)
        } else {
            // If unlocked, disable mouse movement
            document.removeEventListener('mousemove', onMouseMove)
        }
    })
}

// Handle mouse movement to rotate the camera/player
function onMouseMove(event) {
    lookBy(event.movementX || 0, event.movementY || 0)
}

// Turns the view by a mouse or finger movement, in pixels
function lookBy(dx, dy, sensitivity = 0.002) {
    if (!pitchObject || !yawObject) return

    // Rotate player left/right (yaw) and camera up/down (pitch)
    yawObject.rotation.y -= dx * sensitivity
    pitchObject.rotation.x -= dy * sensitivity

    // Clamp pitch so the player can't flip upside down
    pitchObject.rotation.x = Math.max(-Math.PI/2, Math.min(Math.PI/2, pitchObject.rotation.x))
}

// Set up keyboard and mouse listeners. Call once at startup.
function setupControls() {
    setupPointerLock()
    
    // Key pressed
    window.addEventListener('keydown', (e) => {
        switch(e.key.toLowerCase()) {
            case 'w': keys.w = true; break
            case 'a': keys.a = true; break
            case 's': keys.s = true; break
            case 'd': keys.d = true; break
            case 'shift': keys.shift = true; break
        }
    })
    
    // Key released
    window.addEventListener('keyup', (e) => {
        switch(e.key.toLowerCase()) {
            case 'w': keys.w = false; break
            case 'a': keys.a = false; break
            case 's': keys.s = false; break
            case 'd': keys.d = false; break
            case 'shift': keys.shift = false; break
        }
    })
}

// Calculate player movement vector based on keys + direction
function getMovementVector(player, speed, deltaTime) {
    const movement = new THREE.Vector3()
    const forward = new THREE.Vector3(0, 0, -1) // Forward direction
    const right = new THREE.Vector3(1, 0, 0)    // Right direction
    
    // Rotate directions to match player's orientation
    forward.applyQuaternion(player.quaternion)
    right.applyQuaternion(player.quaternion)
    
    // Keep movement on the ground (ignore vertical tilt)
    forward.y = 0
    right.y = 0
    forward.normalize()
    right.normalize()
    
    // Move based on keys pressed
    if (keys.w) movement.add(forward) // Move forward
    if (keys.s) movement.sub(forward) // Move backward
    if (keys.d) movement.add(right)   // Move right
    if (keys.a) movement.sub(right)   // Move left
    
    // If moving, normalize so diagonal isn't faster,
    // then apply speed and deltaTime for smooth movement
    if (movement.length() > 0) {
        movement.normalize()
        movement.multiplyScalar(speed * deltaTime)
    }
    
    return movement
}

let bobbingTime = 0

function applyHeadBob(camera, isMoving, isRunning, deltaTime) {
    if (!isMoving) {
        bobbingTime = 0
        camera.position.set(0, 0, 0)   // reset
        camera.rotation.z = 0
        return
    }

    // Speed of the bobbing cycle
    const bobSpeed = isRunning ? 9 : 6
    bobbingTime += deltaTime * bobSpeed

    // Amplitudes (smaller for subtle effect)
    const bobAmountY = isRunning ? 0.04 : 0.025   // vertical bounce
    const bobAmountX = isRunning ? 0.02 : 0.012   // sideways sway
    const tiltAmount = isRunning ? 0.01 : 0.006   // roll tilt

    // Up/down: 1 full sine wave per step
    camera.position.y = Math.abs(Math.sin(bobbingTime)) * bobAmountY

    // Side sway: use cosine so it offsets from vertical
    camera.position.x = Math.sin(bobbingTime * 2) * bobAmountX

    // Roll: slight head tilt with the sway
    camera.rotation.z = Math.sin(bobbingTime * 2) * tiltAmount
}

// Export so other files can use these
export { keys, setupControls, setLookTarget, lookBy, getMovementVector, applyHeadBob }