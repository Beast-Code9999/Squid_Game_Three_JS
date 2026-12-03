# Squid Game - Multiplayer Browser Game

A real-time 3D multiplayer browser game inspired by Netflix's Squid Game series. Built entirely with web technologies - no downloads or installations required for players!

## Features

- **Real-time Multiplayer**: 2-6 players compete simultaneously
- **Two Game Modes**:
  - **Red Light Green Light**: Freeze when the doll turns around or get eliminated
  - **Tug of War**: Type as fast as you can to win
- **3D Graphics**: Smooth 3D rendering using Three.js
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

## How to Play

### Red Light Green Light
1. Move forward when you hear "Green Light"
2. **STOP** completely when you hear "Red Light"
3. Any movement during red light = elimination
4. First to reach the finish line wins!

### Tug of War
1. Type the displayed text as fast and accurately as possible
2. Every correct character pulls the rope
3. Mistakes don't count - keep typing!
4. First team to pull the rope to their side wins!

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
│       └── networking/        # Socket.IO client
│
├── server/
│   └── server.js              # Socket.IO server: rooms, match flow, move checks
│
└── shared/                    # Rules and config used by both client and server
    ├── config.js              # Field layout, finish line, player speed
    └── rlgl.js                # Seeded red/green light timeline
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