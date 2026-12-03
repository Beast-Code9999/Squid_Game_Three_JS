# Squid Game - Multiplayer Browser Game

A real-time 3D multiplayer browser game inspired by Netflix's Squid Game series. Built entirely with web technologies - no downloads or installations required for players!

## Features

- **Real-time Multiplayer**: 2-20 players per room
- **Single player**: play the same five rounds offline against 3-15 bots
- **Five rounds per match**, played in order until one player is left. Eliminations carry over, and players who are out watch the rest.
  1. **Red Light Green Light**: Freeze when the doll turns around or get eliminated
  2. **Candy Carving**: Trace a shape on a candy disc without cracking it
  3. **Marbles**: Pair up and bet marbles on odd or even
  4. **Stepping Stones**: Cross a bridge where one tile of each pair breaks
  5. **Tug of War**: Type as fast as you can; the first to finish wins the match
- **Phones and tablets**: touch controls (hold to run, drag to look); every round works by touch
- **3D Graphics**: Smooth 3D rendering using Three.js
- **Sound**: the doll's song plus sound effects made in the browser (no audio files)
- **AI Bots**: 15 AI opponents with realistic behavior
- **Cross-Browser**: Works on Chrome, Firefox, Edge, and Opera

## Play Now

**Live Demo**: [https://stirring-semolina-c2bcc33.netlify.app/](https://stirring-semolina-c2bcc33.netlify.app/)

No installation needed - just click and play!

## Tech Stack

**Frontend:**
- Three.js (3D graphics)
- Vanilla JavaScript
- Vite (build tool)

**Backend:**
- Node.js
- Express
- Socket.io (WebSocket communication)

## Running Locally

### Prerequisites

- Node.js (v18 or higher)
- npm (comes with Node.js)

### Installation

1. **Clone the repository**
```bash
git clone https://github.com/Beast-Code9999/Squid_Game_Three_JS.git
cd Squid_Game_Three_JS
```

2. **Install dependencies** (root, client and server)
```bash
npm install
cd client && npm install && cd ..
cd server && npm install && cd ..
```

3. **Start the game server and the client together**
```bash
npm run dev
```

4. **Open the game in two browser windows**
```
http://localhost:5173
```

A match needs at least 2 players. When the page is served from `localhost`, the client connects to the local server on port 3000 automatically (see `client/src/config/env.js`).

### Checks

```bash
npm test       # unit tests for the shared game rules
npm run lint   # ESLint for client, server and shared code
```

### Testing a round on its own

Environment variables for the server, for local testing:

| Variable | Effect |
| --- | --- |
| `ROUNDS=candy,tug` | Play only these rounds, in this order (`rlgl`, `candy`, `marbles`, `stones`, `tug`) |
| `ROUND_INTRO_MS=3000` | Shorter "next round" card |
| `RLGL_DURATION_MS`, `CANDY_DURATION_MS`, `MARBLES_DURATION_MS` | Shorter rounds |
| `MARBLES_TURN_MS`, `STONES_TURN_MS`, `TUG_READY_TIMEOUT_MS` | Shorter turn and ready timers |

For single player in the browser, the same settings can be set before the page loads with `window.process = { env: { ROUND_INTRO_MS: '3000' } }`.

In development, `Shift+C`, `Shift+M`, `Shift+B` and `Shift+T` open the candy, marbles, bridge and tug levels without a match.

## How to Play

### Red Light Green Light
On a phone, hold the **Run** button to move and drag the screen to look around.

1. Move forward when you hear "Green Light"
2. **STOP** completely when you hear "Red Light"
3. Any movement during red light = elimination
4. First to reach the finish line wins!

### Candy Carving
1. Hold the mouse button (or your finger) down and trace the line with the needle
2. Going too fast or straying off the line cracks the candy, and a cracked candy is out
3. Carve the whole shape before the timer runs out

### Marbles
1. Players are paired up; with an odd number, one player sits the round out
2. Each turn, the hider secretly holds some marbles and the guesser bets on odd or even
3. A right guess wins the bet from the hider, a wrong one pays it; roles swap every turn
4. Run out of marbles and you're out. When time runs out, whoever has fewer is out

### Stepping Stones
1. Players cross one at a time, in a random order
2. On your turn, jump to the left or right tile (← → or A D)
3. One tile of each pair breaks. Every fall shows the next player which tile holds
4. The bridge has one row fewer than there are players, so someone always makes it

### Tug of War
1. Type the displayed text as fast and accurately as possible
2. Every correct word pulls the rope
3. The first to finish pulls everyone else off the platform and wins

## Project Structure
```
Squid_Game_Three_JS/
├── client/                    # Browser game (Vite + Three.js)
│   ├── public/                # Models, textures, sounds
│   └── src/
│       ├── main.js            # Startup and the frame loop
│       ├── levels/            # One class per game mode (enter / update / exit)
│       ├── game/              # Game objects and Red Light Green Light state
│       ├── ui/                # Overlays and menus
│       ├── core/              # Scene, camera, renderer, controls, lighting
│       ├── networking/        # Socket.IO client
│       └── solo/              # Single player: local match and bots
│
├── server/
│   └── server.js              # Socket.IO server: rooms and lobby
│
└── shared/                    # Rules and config used by both client and server
    ├── config.js              # Field layout, finish line, player speed
    ├── rounds.js              # Round order and names
    ├── match/                 # Runs a match: on the server online, in the browser solo
    │   ├── match.js           # The rounds in order, eliminations, the result
    │   └── rounds/            # One module per round
    ├── rlgl.js                # Seeded red/green light timeline
    ├── candy.js               # Shapes and carving rules (replayed by the server)
    ├── marbles.js             # Betting rules and pairing
    └── stones.js              # Bridge size and layout
```

## Academic Project

This project was developed as part of the ENG303 Bachelor of Computer Science program at Charles Darwin University.

**Research Focus:**
- Browser-based 3D multiplayer game performance
- Real-time networking with WebSockets
- Client-server architecture with client-side prediction

## License

This project is for educational purposes. Assets and game concept inspired by Netflix's Squid Game.

## Author

**Jason Khung Siong Lay**
- GitHub: [@Beast-Code9999](https://github.com/Beast-Code9999)
- Institution: Charles Darwin University

## Acknowledgments

- Supervisor: Dr. Reem Sherif
- Three.js community
- Socket.io documentation
- Netflix's Squid Game for inspiration

---

**⭐ If you found this project interesting, please give it a star!**