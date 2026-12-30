# Ya Osta — Game Design Document

**Version 0.1 (Milestones 0–1).** Living document; updated every milestone.

## 1. High concept

«يا أسطى» is a first-person-capable 3D open-world taxi game that runs in a browser. You live one whole day of an Egyptian taxi driver: wake up in your flat on the fifth floor, ride the elevator down, check the car, work a shift picking up passengers around the fictional coastal city of **بحر النور** (Bahar el-Noor), then sleep and do it again.

- Player fantasy: the street belongs to you — the horn, the fares, the shortcuts, the tea, the checkpoints, the passengers who talk too much.
- Tone: warm, funny, grounded. Egyptian humour, no mockery, no politics, no real institutions.
- Everything is fictional: city, brands, cars, people, police force, radio stations.

## 2. Design pillars (priority order)

1. **Driving feels weighty and satisfying.** The car is the main character. Body roll, suspension travel, tyre slip, engine note and weight transfer all speak to the player before any UI does.
2. **The city feels alive, noisy, funny and unmistakably Egyptian.** Corniche at sunset, kiosks, microbus drivers who stop dead for a passenger, a wedding procession that blocks the street.
3. **Whatever the player touches answers.** Doors open, meters tick, horns get answered, the elevator dings.
4. **It runs smoothly.** A smaller feature that runs at 60 fps beats a bigger one that stutters.

## 3. Core loop

Wake up (flat, floor 5) → elevator down → inspect the car (fuel, tyres, damage) → start the shift → take fares (curb hail, phone app, taxi stands) → agree meter or fixed price → drive with GPS → keep the passenger comfortable → get paid, tipped and rated → refuel / repair → day summary → sleep and save.

## 4. City: بحر النور

Fictional, procedurally generated from a seed, ~3×3 km, streamed in chunks.

- **Districts:** Corniche (sea wall, fishermen, tea carts), Old Downtown (ornate early-1900s facades), the dense popular quarter (narrow alleys, laundry lines), the street market, the university area, the new upscale compound, port & industry, the microbus terminal (الموقف), the desert ring road.
- **Roads:** avenues with medians, two-lane streets, 3–4 m alleys, roundabouts, U-turns (يوتيرن), a bridge, a tunnel, a tram line, a rail crossing, marked and unmarked speed bumps, potholes, road works.
- **Landmarks (fictional):** citadel, lighthouse, library, central station, stadium. Mosques and churches appear as respectful, undamageable architecture.
- **Street detail:** balconies, shutters, laundry, AC units, satellite dishes, clay water jars, chairs saving a parking spot, sand piles, kiosks, palms, parked cars, cats.
- **Determinism:** the same seed always produces the same city. Seed is shown on the new-game screen and stored in the save.

## 5. Driving model

- Per-wheel raycast suspension with spring, damper, travel and anti-roll; tyre slip ratio and slip angle with a simplified Pacejka curve; weight transfer.
- Engine torque curve, automatic gearbox (manual with clutch as an option), differential, brakes, ABS on newer cars only, handbrake.
- Drag, crosswind, and grip per surface (dry, wet, sand, cobbles, oil). Passengers and luggage add mass and move the centre of gravity.
- Motorcycles lean; tuk-tuks are tippy; the microbus is tall and long-braking; the city bus is heavy and wide.
- Speed bumps and potholes are felt through suspension, camera, sound and gamepad rumble.
- Collisions respond by mass and speed: no tunnelling, no jitter, no flying cars, always a way to unstick.
- Two handling presets: **سهل** and **واقعي**, one tuning file per vehicle.

### Milestone 1 reference tuning (classic boxy taxi)

| Property | Value |
| --- | --- |
| Mass | 1050 kg |
| Top speed | ~145 km/h |
| 0–100 km/h | ~18 s (acceptance window 17–19 s) |
| 80–0 km/h braking | 35–45 m |
| Suspension | soft springs, visible body roll |
| Drive | rear-wheel drive, 4-speed automatic |

## 6. Taxi gameplay & economy

- Comfort reacts to bumps, braking, speed, AC, cleanliness and radio choice.
- Passenger archetypes: chatterbox, late employee, haggler, sleeper, tourist, student, bride heading to the wedding hall, urgent hospital ride, the one who forgets a bag (return quest).
- Branching Egyptian-Arabic dialogue, 300+ lines, no repeats in the same day; choices move mood, tip and rating.
- Expenses: fuel, maintenance, fines, rent. Progression: reputation → better cars → new areas → your own small fleet.
- Side jobs: microbus line (الأجرة ورا), motorcycle delivery, tuk-tuk alleys, parking challenges, time trials with ghost replays.

## 7. Checkpoints & traffic law

Checkpoints (كماين) appear at changing spots, more often at night: lights, cones, a queue of cars. Stop, open the glovebox, hand over the licence and the car papers; sometimes a trunk check. Expired papers mean a fine, renewed at the traffic office. Running a checkpoint starts a non-violent chase with a heavy penalty. Speed cameras, red lights and wrong-way driving produce fines listed on the in-game phone. Uniforms are fictional; dialogue stays neutral and respectful.

## 8. Art direction

Grounded realism: PBR materials, warm Egyptian sun, dusty haze, sea blue, neon and fluorescent shop lights at night. No cartoon styling. Scale is 1 unit = 1 m. Arabic text is rendered with canvas/HTML, never from 3D glyphs.

## 9. Audio

Layered engine by RPM and load, gear shifts, skids, suspension thumps, impacts by material and energy, per-vehicle doors, elevator, footsteps by surface. District ambience by hour. Radio stations with original or CC0 music and a host who comments on traffic and weather. Closed windows muffle the street; tunnel, stairwell and elevator have their own reverb. Audio starts after the first tap (browser rule).

## 10. UI

Arabic-first (RTL) with an English option, over a live city background, loading tips, interactive tutorial. HUD: speed, fuel, damage, meter, passenger mood, minimap and GPS. In-game smartphone: ride requests, map, wallet, messages, fines, camera, radio. Controls: keyboard/mouse, gamepad with vibration, touch in landscape.

## 11. Accessibility

Subtitle size, colour-blind-safe indicators, camera shake and motion blur toggles, remappable keys, a "reduce motion" mode.

## 12. Signature moments

A wedding procession blocking a street; a power cut that darkens a district and stops the elevator; Ramadan lanterns and empty streets at iftar; Eid events; a football-win celebration jamming the roads; regular passengers who remember you; a street cat that adopts your car.

## 13. Fifteen extra ideas (ranked by value ÷ effort)

1. Radio call-in show where listeners insult your driving (high value, low effort).
2. Passenger requests a "shortcut" through an alley that is clearly too narrow (high/low).
3. Tea cart (كشري/شاي) that restores energy between fares (high/low).
4. A rival taxi driver who keeps stealing your fares (high/medium).
5. Wedding procession escort mission (high/medium).
6. Loose chickens / a goat in the back seat that affects handling noise (medium/low).
7. Street cat that sleeps on the bonnet and must be moved gently (medium/low).
8. Road-works detour that changes the GPS route every day (medium/medium).
9. Traffic officer who waves you through, or doesn't (medium/low).
10. Passenger who wants the radio on a specific station and rates you on it (medium/low).
11. Fuel-station attendant upsell mini-dialogue (medium/low).
12. Microbus race along the corniche (medium/medium).
13. Neighbour who steals your parking spot; move his car or wait (medium/medium).
14. Photographer tourist who pays extra for a "scenic route" (medium/medium).
15. Night shift only: street lights go out district by district (high/high).

## 14. Out of scope, on purpose

Weapons, blood, gore, real brands, real people, real police insignia, real flags, paid assets, any copied map or asset from an existing game.
