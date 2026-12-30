# Ya Osta — Technical Architecture

## Stack

| Layer | Choice | Notes |
| --- | --- | --- |
| Language | TypeScript (strict) | `noImplicitAny`, `strictNullChecks`, no `any` in game code |
| Build | Vite 8 | `base: /ya-osta/` for GitHub Pages |
| Render | Three.js 0.188 (WebGL2) | see "Deviations" for the WebGPU decision |
| Physics | Rapier 3D 0.21 (`@dimforge/rapier3d-compat`, WASM inlined) | fixed 60 Hz step, render interpolation |
| Vehicle | Rapier `DynamicRayCastVehicleController` | 4 raycast wheels, per-wheel engine/brake/steering |
| Audio | Web Audio API | procedural engine, wind, tyre, horn, UI clicks |
| UI | HTML/CSS overlay, Arabic-first RTL | DOM, no framework |
| Hosting | GitHub Pages, repo `noorapp50-sudo/ya-osta` | static, no server |

## Module layout

```
src/
  core/      loop.ts (fixed-step loop), input.ts (keyboard/touch/gamepad), events.ts
  physics/   spec.ts (tuning data), vehicle.ts (raycast vehicle, gearbox, brakes)
  world/     track.ts (test track, props, ground), sky.ts (atmosphere, sun)
  vehicles/  taxi.ts (procedural mesh: body, doors, wheels, interior)
  cameras/   rig.ts (chase, hood, bumper, driver, cinematic, dev free-cam)
  audio/     engine.ts (engine/wind/tyre synth), mixer.ts
  ui/        hud.ts, touch.ts, menu.ts, devpanel.ts
  dev/       selftest.ts (accelerating/braking measurement harness)
sim/         headless physics runs (Node) used to calibrate tuning
docs/        milestone notes, screenshots
```

## Loop

- Fixed physics step `1/60 s` with an accumulator; max 5 substeps per frame to avoid spiral of death.
- Rendering interpolates body transform between the previous and current physics pose.
- The loop pauses when `document.hidden` and on `blur`.

## Vehicle model

- Chassis: dynamic rigid body, cuboid collider, mass 1050 kg set through `setAdditionalMassProperties`, centre of mass below the geometric centre.
- Wheels: raycast suspension, `restLength 0.30 m`, travel `0.22 m`, radius `0.31 m`, friction slip tuned per axle.
- Engine: torque curve + 4-speed automatic gearbox, wheel force = `min(maxForce, P/v)` through the gear ratio, reverse handled by the same curve with a reduced cap.
- Brakes: pedal splits front/rear with a bias; handbrake locks the rear axle so the rear slides.
- Steering: speed-sensitive maximum angle, rate-limited toward the target, self-centring.
- Anti-roll is implicit in the suspension tuning; the CoM height is the main lever for visible body roll.

## Determinism & testing

- The vehicle module has no rendering dependency, so `sim/` runs the exact same code in Node against a flat ground to calibrate 0–100 km/h, braking distance and top speed.
- In the browser, `?selftest=1` runs the same measurements on the live track and writes a JSON report into `#selftest-report` (also `window.__SELFTEST__`).
- Both must agree within 5% before a driving change is accepted.

## Performance budget (milestone 1)

- 60 fps at 1080p on a mid-range laptop; 30 fps on a mid-range Android phone.
- < 300 draw calls, < 150k triangles on the test track.
- Payload budget: first playable < 20 MB (Three.js ~700 kB, Rapier WASM ~2.5 MB, app code < 200 kB).

## Deviations from the brief (recorded, not silent)

1. **WebGPU renderer.** The brief asks for `WebGPURenderer` with a WebGL2 fallback. Milestone 1 ships the WebGL2 renderer only: WebGPU availability in mobile Safari/Firefox is still uneven, and maintaining two material systems doubles the risk of the fallback path breaking. Revisit at milestone 9 (performance polish) once the art pipeline is stable.
2. **recast-navigation.** Not yet needed at milestone 1 (no pedestrians). Added at milestone 4 for the pedestrian navmesh.
3. **GLB/KTX2 pipeline.** Milestone 1 geometry is procedural (no external models), so no compression pipeline is in place yet. It arrives with the first imported assets.
4. **Physics engine.** Rapier's built-in raycast vehicle is used instead of a hand-written tyre model for milestone 1; a custom Pacejka layer is added on top at milestone 8 when the full fleet arrives.
