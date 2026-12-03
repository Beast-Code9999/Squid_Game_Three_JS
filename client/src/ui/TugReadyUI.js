// client/src/ui/TugReadyUI.js
// "Ready to type" button shown before the Tug of War race
import { el } from './dom.js'

let panel = null

function createTugReadyUI() {
    removeTugReadyUI()

    const readyButton = el('button', { className: 'btn', id: 'tug-ready-btn', text: 'Ready to type' })
    const readyStatus = el('div', { className: 'status-text', id: 'tug-ready-status', text: 'Waiting for players…' })
    panel = el('div', { className: 'bottom-panel', id: 'tug-ready-ui' }, [readyButton, readyStatus])
    document.body.append(panel)

    return { container: panel, readyButton, readyStatus }
}

function removeTugReadyUI() {
    if (panel) {
        panel.remove()
        panel = null
    }
}

export { createTugReadyUI, removeTugReadyUI }
