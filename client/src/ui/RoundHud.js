// client/src/ui/RoundHud.js
// HUD shared by the later rounds: a turn or round timer, the round name,
// players left, a status line and a bottom panel for the round's controls.
import { el } from './dom.js'

export function createRoundHud({ title }) {
    const timer = el('div', { className: 'hud-chip hud-chip--timer', attrs: { 'aria-label': 'Time left' } })
    const label = el('div', { className: 'hud-title', text: title })
    const players = el('div', { className: 'hud-chip', attrs: { 'aria-label': 'Players left' } })
    const status = el('p', { className: 'hud-status', attrs: { role: 'status', 'aria-live': 'polite' } })
    const panel = el('div', { className: 'hud-panel' })

    const root = el('div', { className: 'hud' }, [
        el('div', { className: 'hud-top' }, [timer, label, players]),
        status,
        panel
    ])
    document.body.append(root)

    let deadline = null
    let shownSeconds = null
    const tick = () => {
        if (deadline === null) return
        const seconds = Math.max(0, Math.ceil((deadline - performance.now()) / 1000))
        if (seconds === shownSeconds) return
        shownSeconds = seconds
        timer.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
        timer.classList.toggle('hud-chip--urgent', seconds <= 5)
    }
    const interval = setInterval(tick, 200)

    return {
        panel,

        /** Counts down from ms; null hides the timer */
        setTimer(ms) {
            deadline = ms == null ? null : performance.now() + ms
            shownSeconds = null
            // Keep its place in the layout so the title stays centred
            timer.style.visibility = ms == null ? 'hidden' : ''
            tick()
        },

        setPlayers(alive, total) {
            players.textContent = `👤 ${alive}/${total}`
        },

        /** tone: undefined | 'good' | 'bad' */
        setStatus(text, tone) {
            status.textContent = text || ''
            status.hidden = !text
            if (tone) status.dataset.tone = tone
            else delete status.dataset.tone
        },

        remove() {
            clearInterval(interval)
            root.remove()
        }
    }
}
