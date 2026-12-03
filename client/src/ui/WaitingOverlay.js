// client/src/ui/WaitingOverlay.js
// "You finished, waiting for the others" card shown after crossing the line
import { el, cardOverlay } from './dom.js'

let overlay = null
let count = null

export function showWaitingOverlay(completed, total) {
    if (!overlay) {
        count = el('p', { className: 'stat__value' })
        // A clear overlay, so the player can still watch the field behind it
        ;({ overlay } = cardOverlay({ clear: true }, [
            el('h2', { className: 'title', text: 'You finished!' }),
            el('p', { className: 'subtitle', text: 'Waiting for the other players…' }),
            count
        ]))
    }
    updateWaitingOverlay(completed, total)
}

export function updateWaitingOverlay(completed, total) {
    if (count) {
        count.textContent = `${completed}/${total} finished`
    }
}

export function hideWaitingOverlay() {
    if (overlay) {
        overlay.remove()
        overlay = null
        count = null
    }
}
