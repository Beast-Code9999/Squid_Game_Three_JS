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
    showResult({
        isWinner,
        title: isWinner ? '🏆 Victory!' : '💀 Defeated',
        subtitle: `Winner: ${winnerData.name}`,
        winnerData,
        stats
    })
}

/**
 * The end of a match, from the server's game-over event.
 * Everyone still in at the end wins; there may be several, or none.
 */
function showMatchResult({ winners = [], eliminatedCount = 0 }, myId) {
    const isWinner = winners.some(w => w.id === myId)
    const names = winners.map(w => (w.id === myId ? 'You' : w.name))

    let subtitle = 'Nobody survived.'
    if (names.length === 1) subtitle = `Winner: ${names[0]}`
    else if (names.length > 1) subtitle = `Survivors: ${names.join(', ')}`

    showResult({
        isWinner,
        title: isWinner ? '🏆 Victory!' : winners.length === 0 ? 'No winner' : '💀 Defeated',
        subtitle,
        winnerData: {},
        stats: { eliminatedCount }
    })
}

function showResult({ isWinner, title, subtitle, winnerData, stats }) {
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
        el('h1', { className: 'title', text: title }),
        el('p', { className: 'subtitle', text: subtitle }),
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

export { createEndGameUI, showMatchResult, removeEndGameUI }
