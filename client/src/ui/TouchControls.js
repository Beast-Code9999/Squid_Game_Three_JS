// client/src/ui/TouchControls.js
// Phone and tablet controls for Red Light, Green Light: hold a button to
// run, drag anywhere else to look around. Only shown on touch screens.
import { el } from './dom.js'
import { keys, lookBy } from '../core/controls.js'

// Finger drags turn the view faster than a mouse
const TOUCH_LOOK_SENSITIVITY = 0.005

export const isTouchScreen = () => window.matchMedia('(pointer: coarse)').matches

export function createTouchControls(canvas) {
    const runButton = el('button', {
        className: 'touch-run',
        text: 'Hold to run',
        attrs: { 'aria-label': 'Hold to run' }
    })
    document.body.append(runButton)

    const run = (on) => (e) => {
        e.preventDefault()
        keys.w = on
        runButton.classList.toggle('touch-run--active', on)
    }
    runButton.addEventListener('pointerdown', run(true))
    runButton.addEventListener('pointerup', run(false))
    runButton.addEventListener('pointercancel', run(false))
    runButton.addEventListener('pointerleave', run(false))
    runButton.addEventListener('contextmenu', (e) => e.preventDefault())

    // Drag on the scene to look
    let lookPointer = null
    let last = null
    const onDown = (e) => {
        if (e.pointerType === 'mouse' || lookPointer !== null) return
        lookPointer = e.pointerId
        last = { x: e.clientX, y: e.clientY }
    }
    const onMove = (e) => {
        if (e.pointerId !== lookPointer) return
        lookBy(e.clientX - last.x, e.clientY - last.y, TOUCH_LOOK_SENSITIVITY)
        last = { x: e.clientX, y: e.clientY }
    }
    const onUp = (e) => {
        if (e.pointerId === lookPointer) lookPointer = null
    }
    canvas.style.touchAction = 'none'
    canvas.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)

    return {
        // Hidden once the player has finished or is out
        setEnabled(enabled) {
            runButton.hidden = !enabled
            if (!enabled) keys.w = false
        },
        remove() {
            keys.w = false
            runButton.remove()
            canvas.style.touchAction = ''
            canvas.removeEventListener('pointerdown', onDown)
            window.removeEventListener('pointermove', onMove)
            window.removeEventListener('pointerup', onUp)
            window.removeEventListener('pointercancel', onUp)
        }
    }
}
