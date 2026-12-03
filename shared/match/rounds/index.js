// shared/match/rounds/index.js
// Every round the server can run, by the id used in shared/rounds.js
import { rlglRound } from './rlgl.js'
import { candyRound } from './candy.js'
import { marblesRound } from './marbles.js'
import { stonesRound } from './stones.js'
import { tugRound } from './tug.js'

export const ROUND_HANDLERS = {
    rlgl: rlglRound,
    candy: candyRound,
    marbles: marblesRound,
    stones: stonesRound,
    tug: tugRound
}
