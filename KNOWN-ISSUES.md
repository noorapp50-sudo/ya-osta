# Known issues

## Placeholder art that must be replaced (Seif's call, 2026-12-30)

- **The driver on foot is a placeholder.** He is a box torso with a sphere head and stick legs. He will be on screen the whole game, so he must be replaced with a real character: proper head with face, hands with fingers, Egyptian clothing (galabeya, shirt and trousers, hijab variants), and real walk, run, sit, enter-car and door animations. Plan: build the character in Blender and retarget Mixamo animations (Mixamo is allowed by the brief), or use a Mixamo humanoid outright. Until then the placeholder stays and is labelled as such in the UI.
- **Building windows are a painted texture**, not geometry: no real frames, mullions or glass. Ground floors have a shop band, a door and a lit sign now, but no shop openings with interiors. Replacing the facade with modelled window frames, balconies and shop openings is part of the city detail pass.

## Milestone 5 (current build)

- **Bare sand inside the city (fixed).** Seif saw the taxi parked on sand in the middle of a scene (2026-12-30). Two separate causes, both fixed: (1) the sand backdrop plane and the paving plane were 12 mm apart, which is under the depth-buffer precision at 50–100 m, so the sand won the depth test over most of the city and the whole place read as a desert with roads laid on it; the sand now sits 12 cm lower with a polygon offset. (2) the fare system picked kerb points up to 380 m from the player, which can land outside the paved square; `kerbPoint()` now rejects points outside `city.size/2 - 40`. It was not the training ground: `ميدان التدريب` is the separate milestone-1 track scene and does not exist inside the city.
- The passenger does not walk into the car with a door animation: they walk to the near side and disappear. No short camera move on boarding yet.
- The rider's rating only reacts to waiting time; it does not react to collisions, hard braking or running lights.
- Distance on the trip card is the odometer, so a trip that was teleported (debug) shows a short distance.

## Milestone 3

- The elevator serves the ground floor and the fifth floor only, and there are no stairs yet.
- There is no flat interior on the fifth floor yet, and no doorman.
- The hero cannot sit in the car with an animation: he disappears when he gets in and reappears beside the door.
- The home building has no lift indicator panel or floor display.

## Milestone 2

- Buildings are single boxes with a repeating facade texture: no balconies, shop fronts, signs, roofs or interiors yet.
- City streets have no traffic, pedestrians, lights or parked cars yet.
- No chunk streaming: the whole 2.5 km city is in memory at once. It is cheap now (~150 draw calls) but streaming arrives with more detail.
- Minimap is a road graph only, no landmarks or route yet.
- One building style has stretched windows on very tall towers.

## Milestone 1 (current build)

- **FPS not yet measured on real hardware.** The only browser used so far is a software-rendered cloud browser (4 FPS there). Draw calls are 223 and 14.7k triangles on the test track, which should be comfortable on a GPU, but the 60 FPS acceptance is still unproven.
- Body roll measured from physics is ~1.4° in a 0.5 g corner; the visual lean on top of it brings it to ~4°, still to be judged on screen.
- Hood and bumper cameras show part of the bonnet at the bottom of the frame.
- The horizon line between the sand plane and the sky is still visible at the far end of the straight.
- Taxi roof sign lettering is flat Latin "TAXI": Blender's built-in font has no Arabic, and the sign is 36 cm wide, so an Arabic word would need a font file and shaping.
- The taxi interior is basic (dashboard, wheel, seats, mirror) with no door cards, headlining detail or passengers yet.
- The taxi still spawns on the training ground, so side and rear reference shots stand on sand rather than asphalt; it moves to the street in milestone 4.
- The modelled taxi has no ambient-occlusion or dirt pass yet; it reads clean next to the weathered buildings.
- Rooftop water tanks are removed: standing above a parapet they read as a box floating in the sky at city distance. They come back when roofs get parapets, stair bulkheads and shadow.
- Traffic keeps a gap to the car in front, stops at a red light and stops behind the player's taxi, but there is no cross-traffic priority at junctions: two cars on crossing roads can still touch. A first attempt (yield to any car near the junction) starved the grid and was reverted; it needs a proper junction model with a queue per approach.
- No damage, no doors opening yet, no pedestrians, no city: those are milestones 3+.
- WebGPU renderer not used yet (see TECH.md, deviations).
- Audio was not audible in the headless browser test; it needs one manual listen on a real device.

## Fixed during milestone 1

- Start screen was hidden behind the loading overlay (the button could not be clicked).
- `await audio.start()` could hang forever in a browser without audio output and blocked the game from starting.
- Ground collider was small enough that a long full-throttle run could leave the world; it is now 8 km across.
- Palms were ~320 separate meshes; they are now two instanced meshes.

## Traffic cars are still boxes
`src/world/city/traffic.ts` builds its sedan, van and truck from `BoxGeometry`.
A plain sedan is now modelled at `public/assets/vehicles/car.glb` (8,264 tris,
no livery, body material named `car_body` so the fleet can tint each instance).
Next step: load that glb in `traffic.ts`, merge its meshes per material, and use
it for the `sedan` kind with a per-instance colour; keep the box builders only
until the swap is verified on screen.

## Driving camera has no wall collision
`src/cameras/rig.ts` places the chase camera at a fixed distance behind the taxi
and never raycasts, so reversing into a wall or parking nose-to-wall puts the
camera inside the building or inside the car body. The foot camera already does
a raycast (`boom` in main.ts); the driving rig needs the same, clamped to a
minimum of about 2.6 m so it never enters the taxi itself.

## Boarding shot is hard to test in a throttled tab
The cut only latches when the fare state is `boarding`, which needs the taxi
inside the 8 m pickup ring at under 4 km/h. Add a `?pose=board` dev hook that
puts the passenger beside the cab and starts the cut, so the shot can be
photographed without driving.
