// client/src/ui/WaitingOverlay.js
// "You finished, waiting for the others" panel shown after crossing the line

let overlay = null

export function showWaitingOverlay(completed, total) {
    if (overlay) {
        updateWaitingOverlay(completed, total)
        return
    }

    overlay = document.createElement('div')
    overlay.style.cssText = `
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: rgba(0, 0, 0, 0.9);
        padding: 40px 60px;
        border-radius: 15px;
        color: white;
        font-family: monospace;
        text-align: center;
        z-index: 1000;
        border: 3px solid #4ecdc4;
    `
    overlay.innerHTML = `
        <h2 style="margin: 0 0 20px 0; font-size: 32px; color: #4ecdc4;">You Finished!</h2>
        <p style="margin: 0; font-size: 20px;">Waiting for other players...</p>
        <p id="waiting-count" style="margin: 10px 0 0 0; font-size: 24px; font-weight: bold;"></p>
    `
    document.body.appendChild(overlay)
    updateWaitingOverlay(completed, total)
}

export function updateWaitingOverlay(completed, total) {
    const count = overlay && overlay.querySelector('#waiting-count')
    if (count) {
        count.textContent = `${completed}/${total} completed`
    }
}

export function hideWaitingOverlay() {
    if (overlay) {
        overlay.remove()
        overlay = null
    }
}
