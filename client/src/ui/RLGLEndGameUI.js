// client/src/ui/RLGLEndGameUI.js
// Result popups for Red Light Green Light
import { el, cardOverlay } from './dom.js'

let current = null

function show(variant, title, message, buttons) {
    removeRLGLEndGameUI()
    const { overlay } = cardOverlay({ variant, modal: true }, [
        el('h1', { className: 'title', text: title }),
        el('p', { className: 'subtitle', text: message }),
        el('div', { className: 'btn-row' }, buttons)
    ])
    current = overlay
    buttons[0].focus()
}

/** Eliminated: moved during red light, or ran out of time */
export function createRLGLDefeatedUI(reason = 'You moved during red light!') {
    show('danger', 'Eliminated', reason, [
        // The doll and bots keep going, so the player can watch the rest
        el('button', { className: 'btn btn--ghost', text: 'Watch', onClick: removeRLGLEndGameUI }),
        el('button', { className: 'btn', text: 'Play again', onClick: () => window.location.reload() })
    ])
}

/** Crossed the finish line */
export function createRLGLVictoryUI() {
    show(undefined, 'You made it!', 'You survived Red Light, Green Light.', [
        // The game moves on to the next round once everyone has finished
        el('button', { className: 'btn', text: 'Continue', onClick: removeRLGLEndGameUI })
    ])
}

export function removeRLGLEndGameUI() {
    if (current) {
        current.remove()
        current = null
    }
}
