// client/src/core/lighting.js
import * as THREE from 'three'

// Lights shared by every level
export function addLights(scene) {
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7)
    scene.add(ambientLight)

    const sunLight = new THREE.DirectionalLight(0xfff4e6, 1.2)
    sunLight.position.set(100, 150, 50)
    sunLight.castShadow = true
    // 2048 is plenty for a 100 x 300 field and costs a quarter of 4096
    sunLight.shadow.mapSize.width = 2048
    sunLight.shadow.mapSize.height = 2048
    sunLight.shadow.camera.left = -150
    sunLight.shadow.camera.right = 150
    sunLight.shadow.camera.top = 150
    sunLight.shadow.camera.bottom = -150
    sunLight.shadow.camera.near = 0.5
    sunLight.shadow.camera.far = 500
    sunLight.shadow.bias = -0.0001
    scene.add(sunLight)

    const fillLight = new THREE.DirectionalLight(0x87CEEB, 0.4)
    fillLight.position.set(-80, 100, -50)
    fillLight.castShadow = false
    scene.add(fillLight)

    const hemiLight = new THREE.HemisphereLight(0x87CEEB, 0xd4a574, 0.5)
    hemiLight.position.set(0, 50, 0)
    scene.add(hemiLight)
}
