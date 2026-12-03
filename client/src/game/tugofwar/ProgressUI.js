// client/src/game/tugofwar/ProgressUI.js
// Typing progress bars for you (left) and your opponent (right)
import { el } from '../../ui/dom.js'

let hud = null
let sides = null

function createSide(side, badge) {
    const name = el('div', { className: 'race-side__name' })
    const fill = el('div', { className: 'race-side__fill' })
    const root = el('div', { className: `race-side race-side--${side}` }, [
        el('div', { className: 'race-side__badge', text: badge }),
        el('div', { className: 'race-side__info' }, [
            name,
            el('div', { className: 'race-side__bar' }, fill)
        ])
    ])
    return { root, name, fill }
}

function createProgressUI() {
    removeProgressUI()
    sides = { left: createSide('left', 'P1'), right: createSide('right', 'P2') }
    hud = el('div', { className: 'race-hud' }, [sides.left.root, sides.right.root])
    document.body.append(hud)
}

function updateProgressUI(leftProgress, rightProgress) {
    if (!sides) return
    sides.left.fill.style.width = `${leftProgress}%`
    sides.right.fill.style.width = `${rightProgress}%`
}

function setPlayerNames(leftName, rightName) {
    if (!sides) return
    sides.left.name.textContent = leftName
    sides.right.name.textContent = rightName
}

function removeProgressUI() {
    if (hud) {
        hud.remove()
        hud = null
        sides = null
    }
}

export { createProgressUI, updateProgressUI, setPlayerNames, removeProgressUI }
