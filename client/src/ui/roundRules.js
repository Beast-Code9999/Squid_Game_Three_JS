// client/src/ui/roundRules.js
// How each round is played, for the intro card
import { el } from './dom.js'

const key = (text) => el('kbd', { text })

export const ROUND_RULES = {
    rlgl: [
        ['Objective', 'Reach the finish line before time runs out.'],
        ['🟢 Green light', ['Move: ', key('W'), ' ', key('A'), ' ', key('S'), ' ', key('D'), ' · Sprint: ', key('Shift'), ' · Look: mouse (click to capture)']],
        ['📱 On a phone', 'Hold the Run button to move and drag the screen to look around.'],
        ['🔴 Red light', 'Freeze! Once the doll has turned round, any movement eliminates you.'],
        ['Tip', 'You are safe while the doll is still turning, so stop as soon as the song ends.']
    ],
    candy: [
        ['Objective', 'Carve your shape out of the candy before time runs out.'],
        ['How to play', 'Hold the mouse button (or your finger) down and trace the line with the needle.'],
        ['Careful', 'Going too fast or straying off the line cracks the candy, and a cracked candy is out.']
    ],
    marbles: [
        ['Objective', "Win all of your partner's marbles."],
        ['Each turn', 'The hider secretly holds some marbles. The guesser bets marbles on odd or even.'],
        ['Result', 'Guess right and you win your bet from the hider; guess wrong and you pay it. Roles swap every turn.'],
        ['Out', 'Run out of marbles and you are out. With an odd number of players, one player sits this round out.']
    ],
    stones: [
        ['Objective', 'Cross the bridge.'],
        ['How to play', ['On your turn, jump to the left or right tile: ', key('←'), ' ', key('→'), ' or ', key('A'), ' ', key('D'), '.']],
        ['Careful', 'One tile of each pair breaks. Players go one at a time, and every fall shows the next player which tile holds.']
    ],
    tug: [
        ['Objective', 'Type the paragraph faster than your opponents.'],
        ['How to play', ['Type each word exactly, including punctuation, then press ', key('Space'), '.']],
        ['Winner', 'The first to finish pulls everyone else off the platform.']
    ]
}
