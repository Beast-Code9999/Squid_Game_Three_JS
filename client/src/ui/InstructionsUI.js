// client/src/ui/InstructionsUI.js
import { el, cardOverlay } from './dom.js'
import { ROUND_RULES } from './roundRules.js'

/**
 * Shows a rules card. Resolves when the player presses a key or clicks.
 * rules: [[term, description], ...]; descriptions may be arrays of nodes.
 */
function showInstructions(title, rules) {
    const list = el('dl', { className: 'rules' })
    for (const [term, description] of rules) {
        list.append(el('dt', { text: term }), el('dd', {}, description))
    }

    const { overlay } = cardOverlay({ modal: true }, [
        el('h1', { className: 'title', text: title }),
        list,
        el('p', { className: 'hint', text: 'Press any key or tap to continue' })
    ])

    return new Promise((resolve) => {
        const dismiss = (e) => {
            e.preventDefault()
            overlay.removeEventListener('click', dismiss)
            overlay.removeEventListener('touchstart', dismiss)
            document.removeEventListener('keydown', dismiss)
            overlay.remove()
            resolve()
        }
        overlay.addEventListener('click', dismiss)
        overlay.addEventListener('touchstart', dismiss)
        document.addEventListener('keydown', dismiss)
    })
}

function createRLGLInstructions() {
    return showInstructions('Red Light, Green Light', ROUND_RULES.rlgl)
}

export { createRLGLInstructions }
