# Changelog

## 0.3.0 — 2026-12-30

- The driver on foot: procedural figure with a walk cycle, third-person camera with wall collision, first-person camera indoors.
- Enter and exit the taxi with F, with the driver door swinging open and closing.
- The hero's home building: hollow shell with a real doorway and canopy, lobby, sliding elevator doors plus the old brass gate, a working elevator car that carries the player between the ground floor and the fifth, call button, mirror, plaque.
- Facades upgraded: window frames, glass gradients, lit windows, sills, AC units; shop fronts with doors and lit signs.

## 0.2.0 — 2026-12-30

- Deterministic city generator (`src/world/city/generator.ts`): 18×18 intersection grid, 2.5 km across, 8 districts (corniche, downtown, popular, market, university, compound, port, ring), avenues/streets/alleys, ~1,240 buildings, street props. Same seed, same city; 10 seeds validated as fully connected in `sim/city-test.ts`.
- Instanced city renderer (`src/world/city/build.ts`): roads, kerbs, lane markings, five building styles with procedural facades, palms, kiosks, sea; one static collider per building.
- Minimap with the road graph and a heading marker.
- Ground-floor shop fronts, coloured awnings and rooftop water tanks on the city buildings.
- World switch: `?world=city` (default) or `?world=track`, plus `?seed=`.
- Fixes: sky dome follows the camera (it clipped at the city edges), kerbs no longer cut across junctions.

## 0.1.0 — 2026-12-30

- Repository created, project scaffolded (Vite + TypeScript strict + Three.js + Rapier).
- Documents: GDD, TECH, ROADMAP, ASSETS, CREDITS.
- Test track: 700 m straight, long curve, skidpad, speed bumps, cones, gantry.
- Classic boxy taxi: procedural body, four doors, wheels, lights, interior (dashboard, steering wheel, gear lever, seats, mirror).
- Rapier raycast vehicle: per-wheel suspension, 4-speed automatic gearbox, rear-wheel drive, brakes, handbrake.
- Cameras: chase, hood, bumper, driver first person, cinematic.
- Controls: keyboard, touch (landscape), gamepad.
- Procedural engine, wind and tyre audio, started on first tap.
- Physics self-test (`?selftest=1` and `T`): 0–100 km/h, 80–0 km/h braking distance, top speed, body roll.
- Deployed to GitHub Pages.
