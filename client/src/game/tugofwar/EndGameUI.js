// client/src/game/tugofwar/EndGameUI.js
// Final result of the match
import { el, cardOverlay, plural } from '../../ui/dom.js'

let current = null

/**
 * isWinner:   did the local player win the match
 * winnerData: { name, time?, wpm? } (time and wpm only after a typing race)
 * stats:      { eliminatedCount }
 */
function createEndGameUI(isWinner, winnerData, loserData, stats = {}) {
    removeEndGameUI()

    const typingStats = winnerData.time != null
        ? el('div', { className: 'stats' }, [
            stat('Time', `${winnerData.time.toFixed(2)}s`),
            stat('WPM', String(winnerData.wpm))
        ])
        : null

    const eliminated = stats.eliminatedCount > 0
        ? el('p', { className: 'muted', text: `${plural(stats.eliminatedCount, 'player')} eliminated` })
        : null

    const playAgain = el('button', {
        className: 'btn',
        text: 'Play again',
        onClick: () => window.location.reload()
    })

    const { overlay, card } = cardOverlay({ variant: isWinner ? 'gold' : 'danger', modal: true }, [
        el('h1', { className: 'title', text: isWinner ? '🏆 Victory!' : '💀 Defeated' }),
        el('p', { className: 'subtitle', text: `Winner: ${winnerData.name}` }),
        typingStats,
        eliminated,
        el('div', { className: 'btn-row' }, playAgain)
    ])
    card.querySelector('.title').style.animation = isWinner
        ? 'victory-pulse 2s ease-in-out infinite'
        : 'shake 0.5s ease-in-out 2'

    current = overlay
    playAgain.focus()
}

function stat(label, value) {
    return el('div', { className: 'stat' }, [
        el('div', { className: 'stat__label', text: label }),
        el('div', { className: 'stat__value', text: value })
    ])
}

function removeEndGameUI() {
    if (current) {
        current.remove()
        current = null
    }
}

export { createEndGameUI, removeEndGameUI }
