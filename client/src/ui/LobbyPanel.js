// client/src/ui/LobbyPanel.js
// Who's in the room, who's ready, and the countdown to the start
import { el, plural } from './dom.js'

/**
 * onReadyChange(ready) is called when the player toggles Ready.
 * Returns { update(lobby, myId), showCountdown(count), remove() }.
 */
export function createLobbyPanel({ onReadyChange }) {
    const list = el('ul', { className: 'lobby__list' })
    const heading = el('h2', { className: 'lobby__heading', text: 'Lobby' })
    const readyButton = el('button', { className: 'btn', id: 'ready-btn', text: 'Ready' })
    const status = el('p', { className: 'status-text', id: 'ready-status', attrs: { role: 'status' }, text: 'Joining…' })
    const panel = el('section', { className: 'lobby', id: 'ready-ui' }, [heading, list, readyButton, status])
    const countdown = el('div', { className: 'countdown', attrs: { 'aria-live': 'assertive' } })
    document.body.append(panel, countdown)

    let ready = false
    const setReady = (value) => {
        ready = value
        readyButton.textContent = ready ? 'Not ready' : 'Ready'
        readyButton.classList.toggle('btn--danger', ready)
    }

    readyButton.addEventListener('click', () => {
        setReady(!ready)
        onReadyChange(ready)
    })

    function update({ players, minPlayers }, myId) {
        heading.textContent = `Lobby · ${plural(players.length, 'player')}`
        // The lobby only updates before the match, so a countdown that was
        // running has been called off (someone left)
        panel.hidden = false
        countdown.classList.remove('countdown--show')

        list.replaceChildren(...players.map(player => el('li', {
            className: player.id === myId ? 'lobby__player lobby__player--me' : 'lobby__player'
        }, [
            el('span', { className: 'lobby__name', text: player.id === myId ? `${player.name} (you)` : player.name }),
            el('span', {
                className: player.ready ? 'pill pill--ready' : 'pill',
                text: player.ready ? 'Ready' : 'Not ready'
            })
        ])))

        const me = players.find(p => p.id === myId)
        if (me) setReady(me.ready)

        const notReady = players.filter(p => !p.ready).length
        if (players.length < minPlayers) {
            status.textContent = `Waiting for at least ${minPlayers} players…`
        } else if (notReady > 0) {
            status.textContent = `Waiting for ${plural(notReady, 'player')} to get ready…`
        } else {
            status.textContent = 'Everyone is ready!'
        }
    }

    function showCountdown(count) {
        panel.hidden = true
        countdown.textContent = count > 0 ? count : 'GO!'
        // Restart the pulse animation for each number
        countdown.classList.remove('countdown--show')
        void countdown.offsetWidth
        countdown.classList.add('countdown--show')
        if (count <= 0) {
            setTimeout(() => countdown.classList.remove('countdown--show'), 600)
        }
    }

    function remove() {
        panel.remove()
        countdown.remove()
    }

    return { update, showCountdown, remove }
}
