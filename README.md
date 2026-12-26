# DesiPlay — 3D Traditional Indian Gaming Platform

**DesiPlay** is a browser-based, third-person 3D gaming platform inspired by the open playability of Roblox, built to preserve and digitize traditional Indian games.

The first fully playable 3D game is **Gilli Danda (गिल्ली डंडा)**, powered by **Babylon.js**, **Havok 3D rigid-body physics**, **React + TypeScript + Vite**, and **Colyseus** for authoritative 2-player multiplayer.

---

## Features

- **Stylized Low-Poly Indian Village Maidan**: Open dirt playing field with procedural earthen texture, grass patches, chalk strike circle & corridor lines, 10m–75m distance flags, Neem & Coconut Palm trees, colorful limewashed village houses with terracotta roofs, festive bunting arch, dynamic shadows, and warm sunlit sky.
- **Controllable 3D Humanoid Character**: Procedural Roblox-inspired character wearing a Kurta & headband, with smooth walking, running, idle, tip-lift, coiled swing-charge, and follow-through animations holding a physical wooden Danda.
- **Real Havok 3D Physics**: Double-tapered wooden Gilli with a `CONVEX_HULL` Havok rigid body, realistic mass, angular momentum, off-center tip-lift impulses, real-time danda-segment-to-gilli midair collision detection, ground restitution bounces, and rolling friction.
- **Single-Player Modes**:
  - **Practice Mode** (unlimited attempts with live distance markers)
  - **5-Shot Challenge** (5 attempts, total score, best distance, accuracy tracking, and end-of-challenge scorecard)
- **Authoritative 2-Player Multiplayer (Colyseus)**:
  - Create a room with a shareable 5-character room code
  - Join by room code with a waiting lobby
  - Two visible 3D characters with smooth remote movement interpolation
  - Authoritative server-side Gilli physics & turn-based scoring
  - Match restart and disconnect handling
- **Desktop & Mobile Controls**: Full keyboard/mouse support plus touch virtual joystick, camera drag pad, and tactile Lift / Hold-to-Swing / Align / Reset buttons.
- **Modular Platform Architecture**: Future games (**Lagori**, **Patang / Kite Flying**, **Kancha**, **Kabaddi**) are pre-registered in `GameRegistry` and can be added without modifying core engine or UI code.

---

## Installation & Running

### Prerequisites
- Node.js 20+ and npm 10+

### Setup
```bash
npm install
```

### Run Single-Player + Multiplayer Together (Recommended)
```bash
npm run dev:all
```
- **Client (Vite)**: `http://localhost:5173`
- **Multiplayer Server (Colyseus)**: `http://localhost:2567`

### Run Individually
```bash
# Client only (single-player works standalone)
npm run dev

# Colyseus multiplayer server only
npm run dev:server
```

---

## Controls

### Desktop
| Key / Input | Action |
| --- | --- |
| `W A S D` / Arrow Keys | Move character |
| `Shift` | Run |
| `Right Mouse Drag` | Rotate third-person camera |
| `Mouse Wheel` | Zoom camera in / out |
| `E` | Snap into ideal batting stance beside the Gilli |
| `Space` | Strike the tapered tip of the Gilli to flip it into the air |
| `Hold Left Mouse Button` | Charge swing power |
| `Release Left Mouse Button` | Execute midair Danda swing |
| `R` | Reset current attempt |
| `Escape` | Pause menu |

### Mobile / Touch
- **Left Virtual Joystick**: Move & run
- **Right Screen Drag**: Orbit camera
- **ALIGN**: Snap to batting stance
- **LIFT**: Flip Gilli tip
- **HOLD SWING**: Charge & release to strike midair
- **RESET**: Reset attempt

*(Tip: You can also force Mobile Touch Controls ON in **Settings** to test them on desktop.)*

---

## Testing Two-Player Multiplayer Locally

1. Start both client and server:
   ```bash
   npm run dev:all
   ```
2. Open **Browser Window 1** at `http://localhost:5173`, click **2P Multiplayer**, enter your name, and click **Create New Room**. Note the 5-character room code (e.g. `K7M3P`).
3. Open **Browser Window 2** at `http://localhost:5173`, click **2P Multiplayer**, enter a second player name, type the room code, and click **Join Room**.
4. The 5-round turn-based match starts automatically! Both windows display both 3D characters, authoritative server-simulated Gilli flight, and a shared live scoreboard.

---

## Architecture

```text
src/
  platform/
    types.ts                 # Shared platform types, settings, IGameInstance
    GameRegistry.ts          # Modular registry for Gilli Danda & future Indian games
    GameLauncher.ts          # Safe lifecycle manager with full scene disposal
  engine/
    SceneManager.ts          # Babylon.js Engine/Scene, render loop, hardware scaling
    PhysicsManager.ts        # Havok WASM loader, fixed timestep, rigid-body helpers
    InputManager.ts          # Unified desktop & mobile input abstraction
    CameraManager.ts         # 3rd-person follow, collision prevention, swing & shot-follow cams
    AudioManager.ts          # Procedural Web Audio synthesizer (wood cracks, bounces, chimes)
  games/
    gilli-danda/
      GilliDandaGame.ts      # Main game orchestrator (single-player & multiplayer)
      config/
        physicsConfig.ts     # Centralized tunable physics parameters
      scenes/
        VillagePlaygroundScene.ts  # Procedural low-poly Indian village maidan
      entities/
        PlayerCharacter.ts   # Procedural humanoid + remote interpolation
        GilliEntity.ts       # Double-tapered Havok rigid-body Gilli
        DandaEntity.ts       # Physical wooden Danda with world segment geometry
      animations/
        CharacterAnimator.ts # Idle, walk, run, lift, charge, and swing animations
      physics/
        GilliPhysicsController.ts  # Segment-to-gilli contact detection & settling
      gameplay/
        ScoringSystem.ts     # Distance measurement, accuracy, simplified scoring
        GameLoopController.ts      # 4-phase gameplay loop & HUD state snapshots
  multiplayer/
    MultiplayerClient.ts     # Colyseus client wrapper with room-code lookup
    types.ts
  components/                # Roblox-inspired HomeScreen, GameHUD, Modals, MobileControls
  App.tsx

server/
  index.ts                   # Express + Colyseus WebSocket server + room-code API
  rooms/
    GilliDandaRoom.ts        # Turn-based 2P room with 60Hz simulation loop
    schema/GilliDandaState.ts
  physics/
    ServerGilliPhysics.ts    # Authoritative server-side 3D Gilli simulation

tests/
  scoring.test.ts
  gameLoop.test.ts
  serverPhysics.test.ts
```

---

## Automated Tests & Production Build

```bash
# Run automated unit tests (scoring, game loop, authoritative server physics)
npm test

# Type-check and build frontend bundle
npm run build

# Type-check and build Colyseus server
npm run build:server
```

---

## Gameplay Rules Note

This initial prototype uses a **simplified distance-based scoring system** (horizontal meters traveled + midair contact accuracy bonus + chalk corridor bonus). Traditional Gilli Danda has rich regional variations across India, and these simplified rules are intended for an approachable 3D prototype rather than representing every regional rule set.
