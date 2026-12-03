// client/src/core/sfx.js
// Short sound effects, made in the browser with the Web Audio API so there
// are no audio files to load. playSound('glass') etc.
//
// Browsers only allow sound after the player has clicked or pressed a key,
// so the audio context starts on the first one.

const VOLUME = 0.35

let context = null
let master = null
let noise = null

function unlock() {
    if (!context) {
        const AudioContext = window.AudioContext || window.webkitAudioContext
        if (!AudioContext) return
        context = new AudioContext()
        master = context.createGain()
        master.gain.value = VOLUME
        master.connect(context.destination)
        noise = makeNoise()
    }
    if (context.state === 'suspended') context.resume()
}
window.addEventListener('pointerdown', unlock)
window.addEventListener('keydown', unlock)

// One second of white noise, reused for every noisy sound
function makeNoise() {
    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    return buffer
}

// A tone that fades out. Frequency can slide from `from` to `to`.
function tone({ from, to = from, type = 'sine', start = 0, length = 0.2, volume = 1 }) {
    const t = context.currentTime + start
    const osc = context.createOscillator()
    const gain = context.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(from, t)
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + length)
    gain.gain.setValueAtTime(volume, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + length)
    osc.connect(gain).connect(master)
    osc.start(t)
    osc.stop(t + length + 0.05)
}

// A burst of filtered noise
function hiss({ filter = 'bandpass', frequency = 2000, q = 1, start = 0, length = 0.15, volume = 1 }) {
    const t = context.currentTime + start
    const source = context.createBufferSource()
    source.buffer = noise
    const shape = context.createBiquadFilter()
    shape.type = filter
    shape.frequency.value = frequency
    shape.Q.value = q
    const gain = context.createGain()
    gain.gain.setValueAtTime(volume, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + length)
    source.connect(shape).connect(gain).connect(master)
    source.start(t, Math.random() * 0.5)
    source.stop(t + length + 0.05)
}

const SOUNDS = {
    // A new round is announced
    round() {
        tone({ from: 523, length: 0.25, volume: 0.6 })
        tone({ from: 784, start: 0.18, length: 0.45, volume: 0.6 })
    },
    // Your turn (stones, marbles)
    turn() {
        tone({ from: 880, length: 0.12, volume: 0.5 })
        tone({ from: 1175, start: 0.1, length: 0.18, volume: 0.5 })
    },
    // A choice was sent
    click() {
        tone({ from: 1400, to: 900, length: 0.06, volume: 0.4, type: 'triangle' })
    },
    // The candy took damage
    crack() {
        hiss({ frequency: 2600, q: 3, length: 0.09, volume: 0.9 })
        tone({ from: 320, to: 140, type: 'square', length: 0.05, volume: 0.15 })
    },
    // The candy broke in two
    snap() {
        hiss({ frequency: 1800, q: 2, length: 0.25, volume: 1 })
        hiss({ frequency: 3200, q: 4, start: 0.05, length: 0.2, volume: 0.7 })
        tone({ from: 200, to: 60, type: 'square', length: 0.18, volume: 0.25 })
    },
    // The shape came out whole
    pop() {
        tone({ from: 600, to: 1200, length: 0.15, volume: 0.5 })
        tone({ from: 900, to: 1800, start: 0.12, length: 0.2, volume: 0.4 })
    },
    // Landing on a tile that holds
    land() {
        tone({ from: 140, to: 70, length: 0.18, volume: 0.9 })
        hiss({ filter: 'lowpass', frequency: 600, length: 0.08, volume: 0.4 })
    },
    // A glass tile shattering
    glass() {
        hiss({ filter: 'highpass', frequency: 3000, length: 0.5, volume: 0.8 })
        for (let i = 0; i < 6; i++) {
            tone({ from: 2500 + Math.random() * 3000, start: Math.random() * 0.25, length: 0.3, volume: 0.25 })
        }
    },
    // Marbles changing hands: one click per marble, a few at most
    marbles(count = 1) {
        for (let i = 0; i < Math.min(count, 8); i++) {
            tone({ from: 2200 + Math.random() * 900, start: i * 0.07, length: 0.05, volume: 0.4, type: 'triangle' })
        }
    },
    // You're out
    eliminated() {
        tone({ from: 440, to: 110, type: 'sawtooth', length: 0.7, volume: 0.25 })
    },
    // The match is won
    win() {
        [523, 659, 784, 1047].forEach((f, i) => tone({ from: f, start: i * 0.12, length: 0.35, volume: 0.45 }))
    }
}

export function playSound(name, ...args) {
    if (!context || context.state !== 'running') return
    SOUNDS[name]?.(...args)
}
