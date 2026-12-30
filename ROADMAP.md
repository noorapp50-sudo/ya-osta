# Ya Osta — Roadmap

Each milestone is finished only when it is playable, deployed, tested and meets its acceptance criteria.

| # | Milestone | Acceptance | Status |
| --- | --- | --- | --- |
| 0 | Documents, asset list with licences, project deployed | URL opens on phone and desktop | done |
| 1 | Driving feel: one taxi on a test track, physics, cameras, controls, engine sound | 0–100 in ~18 s, 80–0 in 35–45 m, visible body roll, stable over bumps, handbrake slides the rear | done (60 FPS still unmeasured on real hardware) |
| 2 | Procedural city, streaming, minimap | 10 different seeds give valid, connected cities | in progress: generator + 10-seed validation + minimap done, streaming and city detail next |
| 3 | Hero on foot, doors, entering the car, home building and elevator | 20 elevator rides and 20 car entries without a glitch | in progress: hero on foot, enter/exit and a working elevator done; flat interior, stairs and seat animation next |
| 4 | Traffic, pedestrians, lights | 10 minutes with no permanent jam or stuck NPC | in progress: modelled saloon, microbus and flatbed truck in the fleet, signals and lane gaps done; pedestrian models and the 10-minute jam soak next |
| 5 | Full taxi loop with dialogue, money, rating, save | a full shift survives a page reload | in progress: pickup ring, distance fare, waiting time, tip, trip card, wallet that survives a reload, rating that reacts to braking, boarding cut and rider chatter done; a keyboard-driven end-to-end trip still to run on a machine that is not throttled |
| 6 | Shops, fuel, damage, repairs, checkpoint, fines | every purchase, fine and repair changes the wallet and the car correctly | done: tank, gauge, station with a glazed shop, crash damage, workshop repair, radar checkpoint and fine all verified against the live build; street frontage, shopfronts and screenshots of both sites shipped |
| 7 | Day-night, weather, wind, cloth | each weather type looks and drives differently; includes the mountain road region (snow, conifers) from Seif's technique list | pending |
| 8 | Full fleet with interiors, customisation, side jobs | every vehicle passes the door, mirror and gauge checks; includes the SUV requested in Seif's technique list | pending |
| 9 | Audio, UI, tutorial, mobile and performance polish | a new player finishes a first ride without help | pending |
| 10 | Modes, mods, optional online | — | pending |

## Working order inside a milestone

1. Write/refresh the design notes for the milestone.
2. Build the smallest playable version.
3. Play it in a browser, screenshot it, fix what looks wrong.
4. Run the automated checks (`?selftest=1`, and `sim/` for physics).
5. Deploy, verify the live URL, commit, update CHANGELOG and KNOWN-ISSUES.
