# Changelog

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
