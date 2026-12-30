# Changelog

## Ground fix — 2026-12-30

- The city was reading as a desert with roads laid on it: the sand backdrop plane sat 12 mm under the paving plane, which is below the depth-buffer precision at 50–100 m, so the sand won the depth test almost everywhere. The sand now sits 12 cm lower and carries a polygon offset; the paving shows across the whole built-up area.
- Fare pickups and drop-offs are rejected outside `city.size/2 - 40`, so a rider can no longer be placed on the sand outside the paved square.

## Milestone 5 start — fares — 2026-12-30

- The hero is rebuilt as a capsule humanoid with real joint pivots: thighs, shins, upper arms, forearms, hands, feet, chest taper, brow, eyes and nose. The walk cycle now folds knees and elbows instead of swinging whole boxes, and an idle sway plays when standing still.
- Passengers hail: a waiting passenger stands on the kerb facing the road with the right arm up, waving, and lowers it once aboard.
- Pickup and drop-off markers: a floating cone, a ground ring and an expanding pulse ring. Yellow for the pickup, green for the drop-off, so the destination reads at a glance from the cab.
- The fare is billed on distance actually driven (odometer while a passenger is aboard), not on elapsed time: 8 EGP base plus 4 EGP per kilometre, rounded. Teleports over 5 m are ignored so a reset cannot bill the rider.
- Cash HUD: money and trip count in the top corner, with a bump animation on every paid fare.
- Kerb points are rejected if they land inside a building footprint (with a 1.4 m margin); a passenger could otherwise stand in a wall and a drop-off marker could sit where no car can reach.
- The fare line now shows while driving; it used to be force-hidden in the cab, which is exactly when the player needs it.
- Boarding: the passenger lowers their arm, walks to the near side of the cab and only then disappears (with a 3.5 s cap so a moving taxi cannot trap them in a chase).
- Waiting time is billed at 2 EGP a minute while the meter is running and the taxi is under 1 m/s, and a trip ends with a tip of 0–3 EGP on 55% of rides: the toast reads `وصلت — 8 جنيه + 3 بقشيش`.
- The wallet is saved to localStorage after every paid fare and restored on boot, so a shift survives a reload (checked: 11 EGP and 1 trip came back after a full page reload).
- A short cut when the passenger gets in: the camera moves to a 3/4 view behind their shoulder for 1.6 s, pulled in by a wall raycast so it never ends up inside a building, then snaps back to the cab. `?boardcut=<seconds>` stretches it for screenshot tests.
- The rating reacts to driving, not only to waiting: a drop of speed faster than 9 m/s² while a rider is aboard counts as a harsh stop, three of them cost a star and six cost two. Riders below five stars leave a complaint line instead of a thank-you.
- Trip card at the drop-off: "وصلت", a 1–5 star rating (the rider drops a star when they spent more than a quarter of the ride waiting, two when it was more than half), the fare, the tip, the distance in metres or kilometres and a closing line from the rider. It replaces the payout toast so the same numbers are not shown twice.
- Fixed: the roof sign's rear face read `IXAT` — TAXI mirrored. The lettering sits on the front and back faces of the sign, and the back face needed an extra 180° about Z because the text's local +X runs the other way round the screen when seen from +Y. Rebuilt `taxi.glb` from the same script; the sign reads correctly from every angle now.
- Fixed: the on-foot camera boom was ray-casting from inside the hero's own capsule, so it always hit at zero distance and glued the camera to the back of the player's head. The hero's collider is now excluded and the boom sits at its full 4.2 m.

## City life — 2026-12-30

- Sidewalk pedestrians: 90 instanced walkers that follow the kerb lines, hop onto roads near the player when they drift out of range.
- Traffic: 26 vehicles in three body styles (saloon, microbus, small truck) with glazing, wheels, bumpers and per-instance paint, following the road graph in their own lane, keeping a gap to the car in front.
- Traffic signals: poles with three lamps at 12 junctions around the player on a 14-second cycle; cars hold at the line when their approach is red.
- Traffic never deadlocks: cars keep a gap by road position in their own lane, give up after 25 s of waiting, and also stop for the player's taxi. Simulated 15 minutes with the lights cycling and the player moving: at most 3 of 26 cars held at once, longest hold 6 s.
- Paving reworked: one tiled ground plane under the whole city instead of per-block aprons, so the paving stops exactly at the asphalt (no sand over the road, no bare corners at junctions).
- Rooftop tanks weathered and sunk behind the parapet (a bright tank on a far roof read as a box floating in the sky).
- Lane markings softened and made shadow-receiving.

## 0.3.0 — 2026-12-30

- The driver on foot: procedural figure with a walk cycle, third-person camera with wall collision, first-person camera indoors.
- Enter and exit the taxi with F, with the driver door swinging open and closing.
- The hero's home building: hollow shell with a real doorway and canopy, lobby, sliding elevator doors plus the old brass gate, a working elevator car that carries the player between the ground floor and the fifth, call button, mirror, plaque.
- Facades upgraded: window frames, glass gradients, lit windows, sills, AC units; shop fronts with doors and lit signs.

## Taxi asset pass — 2026-12-30

- The taxi is now a modelled asset built by `assets/blender/build_taxi.py` (headless Blender 3.6, exports `public/assets/vehicles/taxi.glb`, 8.8k triangles, 11 materials).
- Proportions follow the Egyptian white taxi (Fiat 128 / Skoda Felicia): 4.30 m long, 1.70 m wide, 1.45 m tall, cabin 46% of the length, short bonnet, square boot.
- Lofted body with cut wheel arches (boolean), raked B and C pillars, chrome bumpers, moustache grille, round headlights, amber indicators, red tail lights, mirrors, plates, checker livery band, roof sign with flat TAXI lettering.
- Interior: dashboard, steering wheel (spins with the steering), seats, rear bench, rear-view mirror.
- Doors, wheels and the steering wheel are separate nodes, so the existing physics, suspension travel and door animation drive the model: `door_fl/fr/rl/rr`, `wheel_fl/fr/rl/rr`, `steering_wheel`.
- Braking and indicators are re-bound to the model's own emissive materials.
- The Blender script can render three preview angles (`--render`) without a browser; the renders live in `assets/blender/preview/`.
- Lane markings now receive shadows and are a softer white so they stop reading as floating strips.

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
