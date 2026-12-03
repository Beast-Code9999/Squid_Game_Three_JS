// client/src/ui/dom.js
// Small helper for building UI. Text always goes through textContent, so
// player names and other server data can never be interpreted as HTML.

/**
 * el('button', { className: 'btn', text: 'Play', onClick: fn }, [children])
 *
 * props: className, text, id, attrs (object of attributes), style (object),
 *        and onX handlers (onClick, onInput, onKeydown, ...)
 * children: elements or strings (strings become text nodes)
 */
export function el(tag, props = {}, children = []) {
    const element = document.createElement(tag)

    for (const [key, value] of Object.entries(props)) {
        if (value === undefined || value === null) continue
        if (key === 'className') element.className = value
        else if (key === 'text') element.textContent = value
        else if (key === 'id') element.id = value
        else if (key === 'attrs') {
            for (const [name, attr] of Object.entries(value)) element.setAttribute(name, attr)
        } else if (key === 'style') Object.assign(element.style, value)
        else if (key.startsWith('on')) element.addEventListener(key.slice(2).toLowerCase(), value)
        else element[key] = value
    }

    for (const child of [].concat(children)) {
        if (child === null || child === undefined || child === false) continue
        element.append(child)
    }
    return element
}

/** A full-screen overlay holding one card. Returns { overlay, card }. */
export function cardOverlay({ variant, modal = false, clear = false } = {}, children = []) {
    const card = el('div', { className: variant ? `card card--${variant}` : 'card' }, children)
    const classes = ['overlay']
    if (modal) classes.push('overlay--modal')
    if (clear) classes.push('overlay--clear')
    const overlay = el('div', { className: classes.join(' ') }, card)
    document.body.append(overlay)
    return { overlay, card }
}

/** "1 player", "3 players" */
export function plural(count, word) {
    return `${count} ${word}${count === 1 ? '' : 's'}`
}
