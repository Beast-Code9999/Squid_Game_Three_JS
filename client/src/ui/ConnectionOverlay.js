// client/src/ui/ConnectionOverlay.js
// Tells the player when the connection to the server drops after joining
import { el, cardOverlay } from './dom.js'

let current = null

function show(title, message, withButton) {
    hide()
    ;({ overlay: current } = cardOverlay({ variant: 'danger', modal: true }, [
        el('h1', { className: 'title', text: title }),
        el('p', { className: 'subtitle', text: message }),
        withButton
            ? el('div', { className: 'btn-row' },
                el('button', { className: 'btn', text: 'Play again', onClick: () => window.location.reload() }))
            : null
    ]))
}

function hide() {
    if (current) {
        current.remove()
        current = null
    }
}

/** Watches the connection and shows or hides the overlay */
export function watchConnection(network) {
    network.on('connection-change', ({ status }) => {
        // Before Play is pressed, the main menu shows the status itself
        if (!network.playerName) return

        if (status === 'disconnected') {
            show('Connection lost', 'Trying to reconnect…', false)
        } else if (status === 'connected') {
            if (network.inMatch) {
                // The server dropped us from the match; there's no way back in
                show('Disconnected', 'You lost connection and left the match.', true)
            } else {
                hide() // back in the lobby (NetworkManager rejoins automatically)
            }
        }
    })
}
