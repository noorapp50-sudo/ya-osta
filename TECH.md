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


## Visual quality backlog (Seif's technique list, 2026-12-30)

The rule is: nothing goes in all at once, each item is measured, and anything that would hurt mobile frame time is either gated behind a quality preset or replaced with a cheaper equivalent. Decisions are recorded here as they are made.

| Technique | Decision | Where / preset |
| --- | --- | --- |
| ACES filmic tone mapping | in since milestone 1 | always |
| PBR materials (metalness/roughness) | in since milestone 1 | always |
| GPU instancing (procedural instancing) | in since milestone 2: roads, kerbs, markings, buildings, palms, tanks | always |
| Frustum culling | three.js default, plus per-style instanced batches | always |
| Soft shadows | PCFSoft, 2048 map desktop / 1024 mobile, one cascaded sun | always |
| Procedural noise textures | asphalt, sand, kerbs, facades | always |
| Clear coat car paint | MeshPhysicalMaterial clearcoat on the taxi | always |
| Contact shadows under tyres | planned with the vehicle art pass (milestone 8) | always, cheap blob |
| Countersteer | in the steering model (speed-sensitive angle + return rate) | always |
| Tyre slip (visual + audio) | audio in milestone 1, skid marks planned with particles | milestone 7 |
| Emissive + bloom | emissive exists (sign, lights); bloom is a full-screen pass, added with the night pass | milestone 7, Medium+ |
| HDRI sky | procedural sky dome + RoomEnvironment IBL now; a real HDRI replaces it when an asset is licensed | milestone 7 |
| Colour grading / warm highlights, cool shadows | tone mapping + fog now; per-hour grading with the day-night cycle | milestone 7 |
| Volumetric fog / light shafts | exponential fog now; cheap depth-based shafts only at High | milestone 7, High only |
| SSAO | high cost on mobile GPUs; High preset only | milestone 9 |
| Screen-space reflections | High preset only, and only if it holds 30 FPS on the reference phone | milestone 9 |
| Planar reflections | sea and wet road only, one extra render pass, High only | milestone 7, High only |
| Water caustics | animated texture on the sea, no extra pass | milestone 7 |
| Motion blur | off by default (accessibility), High preset opt-in | milestone 9 |
| Subsurface scattering | faked with wrap lighting on skin; real SSS is not worth the cost | milestone 9 |
| Global illumination | approximated with hemisphere light + baked ambient occlusion in the facade textures; real GI is out of budget | — |
| Displacement maps | road detail only, not on buildings | milestone 7 |
| LOD | needed once buildings get real detail (balconies, signs) | milestone 9 |
| Occlusion culling | three.js has none; use city chunk culling + instancing instead | milestone 9 |
| Adaptive rendering (dynamic resolution) | plan: scale render resolution to hold 30 FPS on mobile | milestone 9 |
| Particles (tyre spray, dust, rain) | GPU points, pooled | milestone 7 |
| Rigid bodies, collision, gravity, dynamic props | Rapier already drives the car and the buildings; loose props (cones, crates) next | milestones 4–6 |

Two items from the list are a different environment, not this city: snow, mountains, conifers, forest reflections and sunbeams through trees are built as a **mountain road region** inside milestone 7 (weather and environment), not mixed into the coastal city.

The requested G-Wagon-style SUV joins the fleet in milestone 8 as an additional vehicle, built with separate doors, windows and rims like the taxi.

## Taxi asset pipeline (Blender → glTF → three.js)

- Source: `assets/blender/build_taxi.py`, run headless with Blender 3.6:
  `blender -b --factory-startup -P assets/blender/build_taxi.py -- public/assets/vehicles/taxi.glb` (add `--render` for three Cycles preview angles).
- Geometry: lofted body and greenhouse (rounded-rectangle stations bridged into quads), boolean-cut wheel arches, separate doors, wheels and steering wheel. 8,844 triangles, 11 materials, no texture maps.
- Axes: the car is modelled nose-toward **-Y** in Blender so that after `export_yup` the nose faces **+Z**, which is three.js forward.
- The primitive taxi still owns physics, the cockpit and door logic; `loadTaxiModel()` in `src/main.ts` swaps the visible geometry:
  - `wheel_fl/fr/rl/rr` are moved to `taxi.root` and driven by the suspension loop, `door_fl/fr/rl/rr` stay inside the model (their hinges are in model space), `steering_wheel` replaces the procedural wheel.
  - `setBraking` and `setIndicators` are re-bound to the model's emissive materials.
  - The model is offset `-0.64 m` on Y so its arches sit on the physics wheels.
  - Glass is dark and matte (roughness 0.75, opacity 0.55, no metal); a low roughness turns the whole greenhouse into a white specular sheet under the directional sun.
- Triangle budget: the taxi is a hero asset at ~8.8k triangles, one instance, so it is not instanced or LOD'd.

## Passenger and fare system

`src/game/fare.ts` owns the fare loop as a small state machine (`waiting` → `onboard` → `done`).

- Points come from `kerbPoint()`: pick a random road, walk 20–80% along it, step off the centreline by `road.width/2 + 2.6` on a random side, then reject the point if it lands inside a building footprint (rotated rectangle test, 1.4 m margin). The point carries a facing angle toward the road so the passenger looks like they are hailing.
- Trigger radii: pickup 8 m, drop-off 12 m, both requiring the taxi under 4 m/s. Standing still next to the marker is the whole interaction, so the loop works with keyboard, touch and gamepad input alike.
- Distance is the odometer of the taxi while the passenger is aboard; a step over 5 m is treated as a teleport (reset, debug hook) and not billed.
- Markers are three meshes in one group (cone, ring, pulse) with two colour sets swapped by `tint()`; no per-frame material allocation.

