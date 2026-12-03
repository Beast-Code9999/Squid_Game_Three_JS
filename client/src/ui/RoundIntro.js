// client/src/ui/RoundIntro.js
// "Round 2 of 5" card shown while the server counts down to the next round
import { el, cardOverlay, plural } from './dom.js'
import { ROUND_NAMES } from '@shared/rounds.js'
import { ROUND_RULES } from './roundRules.js'

/**
 * intro: the round-intro event { round, index, total, introMs, alive }
 * Removes itself when the round starts. Returns { remove }.
 */
export function showRoundIntro(intro, { spectating = false } = {}) {
    const rules = el('dl', { className: 'rules' })
    for (const [term, description] of ROUND_RULES[intro.round] || []) {
        rules.append(el('dt', { text: term }), el('dd', {}, description))
    }

    const bar = el('div', { className: 'intro-timer__fill' })
    bar.style.animationDuration = `${intro.introMs}ms`

    const { overlay } = cardOverlay({ variant: spectating ? 'danger' : undefined }, [
        el('p', { className: 'eyebrow', text: `Round ${intro.index + 1} of ${intro.total}` }),
        el('h1', { className: 'title', text: ROUND_NAMES[intro.round] || intro.round }),
        rules,
        el('p', {
            className: 'subtitle',
            text: spectating
                ? "You're out. Watch the others play."
                : `${plural(intro.alive.length, 'player')} left`
        }),
        el('div', { className: 'intro-timer', attrs: { 'aria-hidden': 'true' } }, bar)
    ])

    const remove = () => overlay.remove()
    const timer = setTimeout(remove, intro.introMs)
    return {
        remove() {
            clearTimeout(timer)
            remove()
        }
    }
}
