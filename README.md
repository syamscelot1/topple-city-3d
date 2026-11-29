[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/syamscelot1/topple-city-3d/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/syamscelot1/topple-city-3d/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

# 🌆 TOPPLE CITY 3D — Physics Sandbox

Entry for the make.fun **best-physics-sandbox-game-20261129-0300** bounty ($100; entries open 29 Nov 2026 11:00 WITA, close 30 Nov 2026 11:00 WITA).
See the bounty: [make.fun/bounty/best-physics-sandbox-game-20261129-0300](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300).

A 3D physics sandbox at sunset in the Sunset District. Build towers, bridges and cars from real rigid-body parts — then blow them up, knock them down, and drive through the wreckage. Every collapse is a slow-motion light show under a lightning sky.

## How to play

| Control | Action |
|---|---|
| Click | Place the selected part (ghost preview follows the mouse) |
| R | Rotate the part 45° before placing |
| Right-drag / wheel | Orbit & zoom the camera |
| G, then drag | Grab a part and fling it around |
| B, then click | BOOM tool — detonate anywhere (TNT explodes too) |
| X / Delete tool | Delete a part |
| Space | Pause / resume physics |
| W A S D | Drive the Turbo Racer (spawn it from the scenes panel) |
| C | Cinematic auto-orbit camera |
| H | Help |

**Parts:** Box · Plank · Ball · Wheel · Cylinder · Ramp · TNT — all with real mass, friction, restitution and breakable glue joints.

**One-click scenes:** 🗼 Tower of Doom · 🌉 Bridge Kit · 🏎️ Turbo Racer · 🎲 Domino Storm (40 pieces) · 🔺 Pyramid Siege · 🏰 Castle Walls.

**Challenges (score +100 each):**

- 🏗 **SKY HIGH** — build anything that reaches 10 m high.
- 🌉 **BRIDGE THE GAP** — span the glowing lava pit, then press TEST BALL: the steel ball must roll across.
- 🏁 **FINISH DASH** — drive a vehicle over the checkered finish line.

**World controls:** COLLAPSE IT ALL (shatters every glue joint), gravity on/off (zero-G float), wind, time scale, slow-mo, cinema camera.

## Tech

- Three.js (vendored `three.module.min.js`) — ACES tone mapping, PCFSoft 2048px shadows, custom sunset sky shader, glow sprites, fog, drifting clouds, lightning.
- cannon-es (vendored `cannon-es.min.js`) — rigid-body physics: boxes, spheres, cylinders, wheels, hinge-motor vehicles, breakable point-to-point joints, explosions.
- All sound is synthesized with WebAudio (thuds, explosions, thunder, win fanfare) — no audio files.
- Pure static files under `game/` — no build step, no network requests. Serve with `node serve.ts` and open http://localhost:8080, or open `game/index.html` from any static server.

## Screenshots

1. **Cover** — the Tower of Doom mid-collapse, TNT blast at its base.
2. **Build** — the bridge kit, a player house under construction, ghost preview.
3. **Drive** — the Turbo Racer speeding toward the finish line.
4. **Domino** — the 40-piece Domino Storm mid-topple.
