// client/src/ui/RLGLHud.js
// On-screen display for Red Light Green Light: the light, time left,
// players left and distance to the finish.
import { el } from './dom.js'

const LIGHT_LABELS = {
    go: 'Go!',
    stop: 'Stop!',
    frozen: "Don't move",
    over: 'Time up'
}

export function createRLGLHud() {
    const timer = el('div', { className: 'hud-chip hud-chip--timer', attrs: { 'aria-label': 'Time left' } })
    const light = el('div', { className: 'hud-light', attrs: { role: 'status', 'aria-live': 'polite' } })
    const players = el('div', { className: 'hud-chip', attrs: { 'aria-label': 'Players left' } })
    const distanceFill = el('div', { className: 'hud-distance__fill' })
    const distanceLabel = el('div', { className: 'hud-distance__label' })
    const distance = el('div', { className: 'hud-distance' }, [
        distanceLabel,
        el('div', { className: 'hud-distance__bar' }, distanceFill)
    ])
    const vignette = el('div', { className: 'hud-vignette' })

    const root = el('div', { className: 'hud' }, [
        vignette,
        el('div', { className: 'hud-top' }, [timer, light, players]),
        distance
    ])
    document.body.append(root)

    // Only touch the page when something changed
    const last = {}
    const set = (key, value, apply) => {
        if (last[key] === value) return
        last[key] = value
        apply(value)
    }

    /**
     * state: {
     *   light: 'greenLight' | 'redLight' | 'ended', turning, timeRemaining,
     *   alive, total,       // real players, not bots
     *   progress, metresLeft,
     *   playing             // false once finished or eliminated
     * }
     */
    function update(state) {
        let mode = 'go'
        if (state.light === 'ended') mode = 'over'
        else if (state.light === 'redLight') mode = state.turning ? 'stop' : 'frozen'

        set('mode', mode, (value) => {
            light.textContent = LIGHT_LABELS[value]
            light.dataset.mode = value
            vignette.dataset.mode = value
        })

        const seconds = Math.ceil(state.timeRemaining)
        set('seconds', seconds, (value) => {
            timer.textContent = `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`
            timer.classList.toggle('hud-chip--urgent', value <= 10)
        })

        set('players', `${state.alive}/${state.total}`, (value) => {
            players.textContent = `👤 ${value}`
        })

        set('playing', state.playing, (value) => {
            distance.hidden = !value
        })
        if (state.playing) {
            set('progress', Math.round(state.progress * 100), (value) => {
                distanceFill.style.width = `${value}%`
            })
            set('metres', Math.ceil(state.metresLeft), (value) => {
                distanceLabel.textContent = value > 0 ? `${value} m to the finish` : 'Finish!'
            })
        }
    }

    return { update, remove: () => root.remove() }
}
