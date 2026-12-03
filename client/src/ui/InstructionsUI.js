// client/src/ui/InstructionsUI.js
import { el, cardOverlay } from './dom.js'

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

const key = (text) => el('kbd', { text })

function createRLGLInstructions() {
    return showInstructions('Red Light, Green Light', [
        ['Objective', 'Reach the finish line before time runs out.'],
        ['🟢 Green light', ['Move: ', key('W'), ' ', key('A'), ' ', key('S'), ' ', key('D'), ' · Sprint: ', key('Shift'), ' · Look: mouse (click to capture)']],
        ['🔴 Red light', 'Freeze! Once the doll has turned round, any movement eliminates you.'],
        ['Tip', 'You are safe while the doll is still turning, so stop as soon as the song ends.']
    ])
}

function createTugOfWarInstructions() {
    return showInstructions('Tug of War', [
        ['Objective', 'Type the paragraph faster than your opponents.'],
        ['How to play', ['Type each word exactly, including punctuation, then press ', key('Space'), '.']],
        ['Winner', 'First to finish pulls everyone else off the platform.']
    ])
}

export { createRLGLInstructions, createTugOfWarInstructions }
