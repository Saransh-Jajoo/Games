# KhelLok — 3D Multiplayer Indian Gaming Universe

**KhelLok** is a browser-based 3D multiplayer gaming platform dedicated to traditional Indian games, powered by **Babylon.js (PBR materials & soft shadows)**, **Havok 3D Rigid-Body Physics**, **React + TypeScript + Vite**, and **Colyseus** for authoritative multiplayer across all four game worlds.

---

## Four Playable 3D Worlds

1. **Gilli Danda (गिल्ली डंडा)** — Sunlit Indian village maidan with PBR earthen ground, spectator pavilions, 10m–75m distance flags, Havok tapered-gilli tip-lift & midair strike physics, configurable regional rule sets (Maidan Distance vs Traditional Danda-Length Scoring), Practice, 5-Shot Challenge, and 2P Authoritative Colyseus Multiplayer.
2. **Kancha / Marbles (कंचे)** — Traditional sandstone Indian courtyard with glossy cat's-eye glass marbles backed by Havok spherical rigid-body rolling & collision momentum, aim trajectory guide, Called Target (Chakka) cycling, Target Practice, 8-Shot Circle Challenge, and 1v1 Multiplayer.
3. **Lagori / Seven Stones (लगोरी / पिट्ठू)** — Community playground with a real Havok-simulated 7-stone tower, rubber ball throwing & physical stone scattering, sprint/jump dodging, pick-up & restacking on the central pad, Solo vs AI Defender, and configurable regional rules (Classic 3-Life vs Strict 1-Hit Pithoo).
4. **Patang / Kite Flying (पतंगबाज़ी)** — Sunlit Indian terrace rooftop overlooking a colorful skyline with a dedicated 3D aerodynamic kite physics model (shifting wind gusts, lift, drag, gravity, bank steering, Kheench pull & Dheel line release), catenary-sagged dynamic string rendering, ambient wind audio, Free Flight, and 60s Sky Ring Challenge.

---

## Platform Features

- **KhelLok Game Launcher**: Interactive featured world switcher, category filters, recently played bar, and honest zero-fake-stats cards.
- **Avatar Customization**: Customize player display name, Kurta color, trim/sash accent, and headgear (`Headband`, `Pagdi / Turban`, `Cap`, `None`) applied across all 3D worlds without altering hitboxes.
- **Progression & Cultural Heritage**: XP & leveling, 7 skill-based achievements, per-game local leaderboards, and a dedicated **Cultural Heritage, Origins & Regional Rules** modal for every game.
- **Authoritative Colyseus Multiplayer**: Public Quick Match + Private 5-character Room Codes across all 4 games (`gilli_danda`, `kancha`, `lagori`, `kite_flying`) with server-side validation and 15-second reconnection support.
- **Performance & On-Demand Loading**: Only the active game's 3D world and physics bodies are loaded when launched, with full scene/resource disposal on exit and Low / Medium / High graphics presets.

---

## Quick Start

```bash
npm install

# Run Vite client (http://localhost:5173) + Colyseus server (http://localhost:2567)
npm run dev:all

# Run automated unit tests (all 4 games + progression)
npm test

# Production builds
npm run build
npm run build:server
```
