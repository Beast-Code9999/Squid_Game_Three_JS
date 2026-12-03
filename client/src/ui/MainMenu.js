// client/src/ui/MainMenu.js
// Title screen: choose a name, see whether the server is reachable, press Play
import { el, cardOverlay } from './dom.js'
import { MAX_NAME_LENGTH, cleanPlayerName } from '@shared/names.js'

const NAME_STORAGE_KEY = 'playerName'

// The free server tier sleeps when idle; after this long, explain the wait
const SLOW_CONNECT_MS = 5000
// After this long, the server is probably down rather than asleep
const GIVE_UP_MS = 60000

const STATUS_TEXT = {
    connecting: 'Connecting to the game server…',
    waking: 'The server is waking up. This can take up to a minute.',
    unreachable: "Still can't reach the server. Check your connection or try again later.",
    connected: 'Connected',
    disconnected: "Can't reach the server. Retrying…"
}

/**
 * Shows the menu until the player presses Play.
 * Resolves with { name } ('' means let the server pick one).
 */
export function showMainMenu(network) {
    const nameInput = el('input', {
        className: 'field__input',
        id: 'player-name',
        type: 'text',
        value: loadName(),
        placeholder: 'Your name',
        maxLength: MAX_NAME_LENGTH,
        autocomplete: 'nickname',
        spellcheck: false
    })
    const playButton = el('button', { className: 'btn', id: 'play-btn', text: 'Play online', disabled: true })
    const statusDot = el('span', { className: 'status-dot' })
    const statusText = el('span')
    const status = el('p', { className: 'connection-status', attrs: { role: 'status' } }, [statusDot, statusText])

    const { overlay } = cardOverlay({ modal: true }, [
        el('h1', { className: 'title', text: 'Squid Game' }),
        el('p', { className: 'subtitle', text: 'Multiplayer' }),
        el('label', { className: 'field', attrs: { for: 'player-name' } }, [
            el('span', { className: 'field__label', text: 'Name' }),
            nameInput
        ]),
        el('div', { className: 'btn-row' }, playButton),
        status
    ])

    let shown = null
    let timers = []
    const clearTimers = () => {
        timers.forEach(clearTimeout)
        timers = []
    }
    const showStatus = (key) => {
        shown = key
        statusText.textContent = STATUS_TEXT[key]
        statusDot.dataset.state = key
        playButton.disabled = key !== 'connected'
    }
    const onConnectionChange = ({ status }) => {
        // Socket.IO retries every few seconds and each failed attempt reports
        // 'connecting' again; keep counting from the first attempt
        if (status === 'connecting' && ['connecting', 'waking', 'unreachable'].includes(shown)) return

        clearTimers()
        showStatus(status)
        if (status === 'connecting') {
            timers.push(setTimeout(() => showStatus('waking'), SLOW_CONNECT_MS))
            timers.push(setTimeout(() => showStatus('unreachable'), GIVE_UP_MS))
        }
    }
    const stopListening = network.on('connection-change', onConnectionChange)
    onConnectionChange({ status: network.status })

    nameInput.focus()
    nameInput.select()

    return new Promise((resolve) => {
        const play = (e) => {
            e.preventDefault()
            if (playButton.disabled) return

            const name = cleanPlayerName(nameInput.value)
            saveName(name)
            stopListening()
            clearTimers()
            overlay.remove()
            // Resolve after this key press has finished, so the same Enter
            // can't also dismiss the screen that opens next
            setTimeout(() => resolve({ name }), 0)
        }
        playButton.addEventListener('click', play)
        nameInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') play(e)
        })
    })
}

function loadName() {
    try {
        return localStorage.getItem(NAME_STORAGE_KEY) || ''
    } catch {
        return '' // storage can be blocked (private mode, strict settings)
    }
}

function saveName(name) {
    try {
        localStorage.setItem(NAME_STORAGE_KEY, name)
    } catch {
        // Not saving the name is fine
    }
}
