// client/src/levels/TugOfWarLevel.js
// Tug of War: a typing race. Typing faster pulls the rope your way.
import { Level } from './Level.js'
import { setupTugScene } from '../core/scene.js'
import { setLookTarget } from '../core/controls.js'
import { createTugOfWarScene } from '../game/tugofwar/TugOfWarScene.js'
import { createTugPlayer, animateTugPlayer } from '../game/tugofwar/TugPlayer.js'
import { createProgressUI, updateProgressUI, setPlayerNames, removeProgressUI } from '../game/tugofwar/ProgressUI.js'
import { createTypingUI, startTyping, destroyTypingUI } from '../game/tugofwar/typingUI.js'
import { tugOfWarParagraphs } from '../game/tugofwar/paragraphs.js'
import { createEndGameUI } from '../game/tugofwar/EndGameUI.js'
import { createTugReadyUI, removeTugReadyUI } from '../ui/TugReadyUI.js'

const LOCAL_COLOR = 0x4ecdc4
const OPPONENT_COLOR = 0xff6b6b

// A lead of this many percentage points pulls the rope fully to one side
const FULL_PULL_LEAD = 50
const ROPE_SWING = 5

// After the race: winner pulls the loser off the platform
const END_ANIMATION_SECONDS = 3
const END_SCREEN_DELAY_MS = 3500

export class TugOfWarLevel extends Level {
    enter() {
        const { camera, network } = this.game

        setupTugScene()
        setLookTarget(null, null)

        // Fixed camera looking at both platforms, close enough to see the players
        this.add(camera)
        camera.position.set(0, 48, 48)
        camera.lookAt(0, 42, 0)

        this.tugScene = this.add(createTugOfWarScene())
        this.rope = this.tugScene.userData.rope

        const platformTop = this.tugScene.userData.platformHeight + 1
        const playerY = platformTop + 2

        // Players who are out watch from the side of whoever is listed first
        this.spectating = network.eliminated
        const typists = [...network.players.values()].filter(p => !p.eliminated)
        this.focusId = this.spectating ? typists[0]?.id : network.playerId
        this.leftName = this.spectating ? (typists[0]?.name || 'Player') : 'You'
        this.opponentName = this.pickOpponentName()

        this.left = this.add(createTugPlayer(LOCAL_COLOR, this.leftName, 'left'))
        this.left.userData.baseY = playerY
        this.left.position.set(-40, playerY, 0)

        this.right = this.add(createTugPlayer(OPPONENT_COLOR, this.opponentName, 'right'))
        this.right.userData.baseY = playerY
        this.right.position.set(40, playerY, 0)

        createProgressUI()
        setPlayerNames(this.leftName, this.opponentName)

        this.localProgress = 0
        this.opponentProgress = new Map() // player id -> percentage
        this.paragraph = null
        this.endAnimation = null
        this.raceEnded = false

        this.listenToServer()

        if (this.spectating) {
            this.spectatorPanel = createTugReadyUI()
            this.spectatorPanel.readyButton.remove()
            this.spectatorPanel.readyStatus.textContent = "You're out. Watching the race…"
            return
        }

        createTypingUI({
            network: this.game.network,
            onProgress: (percentage) => {
                this.localProgress = percentage
                this.refreshProgress()
            }
        })
        this.setUpReadyButton()
    }

    pickOpponentName() {
        const opponents = [...this.game.network.players.values()].filter(p => !p.eliminated && p.id !== this.focusId)
        if (opponents.length === 1) return opponents[0].name
        if (opponents.length > 1) return `${opponents.length} opponents`
        return 'Opponent'
    }

    // With several opponents, the bar and rope follow whoever is ahead
    bestOpponentProgress() {
        return Math.max(0, ...this.opponentProgress.values())
    }

    refreshProgress() {
        updateProgressUI(this.localProgress, this.bestOpponentProgress())
    }

    setUpReadyButton() {
        const { network } = this.game
        const readyUI = createTugReadyUI()
        let isReady = false

        readyUI.readyButton.addEventListener('click', () => {
            isReady = !isReady
            if (isReady) {
                network.sendTugReady()
            } else {
                network.sendTugNotReady()
            }
            readyUI.readyButton.textContent = isReady ? 'Not ready' : 'Ready to type'
            readyUI.readyButton.classList.toggle('btn--danger', isReady)
        })
    }

    // ========== SERVER EVENTS ==========

    listenToServer() {
        const { network } = this.game

        this.listen('tug-race-start', (data) => {
            this.paragraph = tugOfWarParagraphs[data.paragraphIndex]
            if (!this.paragraph) {
                console.error('Paragraph not found at index:', data.paragraphIndex)
            }
        })

        this.listen('tug-ready-update', (data) => {
            const status = document.getElementById('tug-ready-status')
            if (status && !this.spectating) {
                status.textContent = `${data.ready}/${data.total} players ready`
            }
        })

        this.listen('tug-typing-start', () => {
            if (this.spectating) return
            removeTugReadyUI()
            if (this.paragraph) {
                this.later(() => startTyping(this.paragraph), 1000)
            }
        })

        this.listen('race-progress', (data) => {
            if (data.playerId === this.focusId) {
                this.localProgress = data.percentage
            } else {
                this.opponentProgress.set(data.playerId, data.percentage)
            }
            this.refreshProgress()
        })

        this.listen('tug-race-end', (data) => {
            this.raceEnded = true
            // The left side wins the animation if it's who we're following
            const leftWon = data.winner.playerId === this.focusId
            const isWinner = data.winner.playerId === network.playerId
            this.endAnimation = { isWinner: leftWon, elapsed: 0 }

            this.later(() => {
                this.removeUI()
                const winner = isWinner ? { ...data.winner, name: 'You' } : data.winner
                createEndGameUI(isWinner, winner, null, { eliminatedCount: data.eliminatedCount || 0 })
            }, END_SCREEN_DELAY_MS)
        })
    }

    // After a race, this level shows the result itself once the rope
    // animation has played
    handleGameOver() {
        if (this.raceEnded) return true
        this.removeUI()
        return false
    }

    // ========== EVERY FRAME ==========

    update(deltaTime) {
        if (!this.left) return

        if (this.endAnimation) {
            this.updateEndAnimation(deltaTime)
            return
        }

        const lead = this.localProgress - this.bestOpponentProgress()
        const pull = Math.max(-1, Math.min(1, lead / FULL_PULL_LEAD))

        animateTugPlayer(this.left, deltaTime, pull)
        animateTugPlayer(this.right, deltaTime, -pull)

        if (this.rope) {
            this.rope.position.x += (pull * ROPE_SWING - this.rope.position.x) * smoothing(0.1, deltaTime)
        }
    }

    // The winner leans back and the loser is dragged to the middle and falls
    updateEndAnimation(deltaTime) {
        const anim = this.endAnimation
        const { isWinner } = anim
        const winner = isWinner ? this.left : this.right
        const loser = isWinner ? this.right : this.left

        anim.elapsed += deltaTime
        const progress = Math.min(anim.elapsed / END_ANIMATION_SECONDS, 1)
        const follow = smoothing(0.05, deltaTime)

        loser.position.x += (0 - loser.position.x) * follow
        loser.rotation.z = progress * (isWinner ? -1.5 : 1.5)
        loser.position.y = Math.max(-20, loser.userData.baseY - progress * 63)

        winner.rotation.z = (isWinner ? -0.5 : 0.5) * (1 + progress * 0.5)

        if (this.rope) {
            const ropeTarget = isWinner ? -10 : 10
            this.rope.position.x += (ropeTarget - this.rope.position.x) * follow
        }
    }

    removeUI() {
        removeTugReadyUI()
        removeProgressUI()
        destroyTypingUI()
    }

    exit() {
        this.removeUI()
        this.left = null
        this.right = null
        super.exit()
    }
}

// Turns a per-frame (60 FPS) easing factor into one that gives the same
// motion at any frame rate
function smoothing(factorAt60fps, deltaTime) {
    return 1 - Math.pow(1 - factorAt60fps, deltaTime * 60)
}
