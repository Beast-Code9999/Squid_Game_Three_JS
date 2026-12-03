// client/src/ui/MainMenu.js
// Title screen: choose a name, then play online (once the server is
// reachable) or solo against bots
import { el, cardOverlay } from './dom.js'
import { MAX_NAME_LENGTH, cleanPlayerName } from '@shared/names.js'

const NAME_STORAGE_KEY = 'playerName'
const BOTS_STORAGE_KEY = 'soloBots'
const BOT_CHOICES = [3, 5, 7, 11, 15]
const DEFAULT_BOTS = 7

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
 * Shows the menu until the player presses a Play button. Resolves with
 * { name, mode: 'online' | 'solo', bots } ('' name means pick one for them).
 */
export function showMainMenu(network) {
    const nameInput = el('input', {
        className: 'field__input',
        id: 'player-name',
        type: 'text',
        value: load(NAME_STORAGE_KEY),
        placeholder: 'Your name',
        maxLength: MAX_NAME_LENGTH,
        autocomplete: 'nickname',
        spellcheck: false
    })
    const playButton = el('button', { className: 'btn', id: 'play-btn', text: 'Play online', disabled: true })
    const soloButton = el('button', { className: 'btn btn--ghost', id: 'solo-btn', text: 'Play solo' })
    const savedBots = Number(load(BOTS_STORAGE_KEY)) || DEFAULT_BOTS
    const botsSelect = el('select', { className: 'field__input', id: 'solo-bots' },
        BOT_CHOICES.map(n => el('option', { value: String(n), text: `${n} bots`, selected: n === savedBots })))
    const statusDot = el('span', { className: 'status-dot' })
    const statusText = el('span')
    const status = el('p', { className: 'connection-status', attrs: { role: 'status' } }, [statusDot, statusText])

    const { overlay } = cardOverlay({ modal: true }, [
        el('h1', { className: 'title', text: 'Squid Game' }),
        el('p', { className: 'subtitle', text: 'Five rounds. One winner.' }),
        el('label', { className: 'field', attrs: { for: 'player-name' } }, [
            el('span', { className: 'field__label', text: 'Name' }),
            nameInput
        ]),
        el('div', { className: 'btn-row' }, playButton),
        status,
        el('div', { className: 'menu-solo' }, [
            el('label', { className: 'field', attrs: { for: 'solo-bots' } }, [
                el('span', { className: 'field__label', text: 'Solo against' }),
                botsSelect
            ]),
            soloButton
        ])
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
        const play = (e, mode) => {
            e.preventDefault()
            if (mode === 'online' && playButton.disabled) return

            const name = cleanPlayerName(nameInput.value)
            const bots = Number(botsSelect.value)
            save(NAME_STORAGE_KEY, name)
            save(BOTS_STORAGE_KEY, String(bots))
            stopListening()
            clearTimers()
            overlay.remove()
            // Resolve after this key press has finished, so the same Enter
            // can't also dismiss the screen that opens next
            setTimeout(() => resolve({ name, mode, bots }), 0)
        }
        playButton.addEventListener('click', (e) => play(e, 'online'))
        soloButton.addEventListener('click', (e) => play(e, 'solo'))
        // Enter plays online when connected, otherwise solo
        nameInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') play(e, playButton.disabled ? 'solo' : 'online')
        })
    })
}

function load(key) {
    try {
        return localStorage.getItem(key) || ''
    } catch {
        return '' // storage can be blocked (private mode, strict settings)
    }
}

function save(key, value) {
    try {
        localStorage.setItem(key, value)
    } catch {
        // Not saving is fine
    }
}
