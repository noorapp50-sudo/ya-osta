# Ya Osta — Asset register

Every asset that ships is listed here with its origin and licence. Milestone 0–1 ships **no third-party art, audio or font files**: all geometry is generated in code and all sound is synthesised at runtime with the Web Audio API.

| Asset | Type | Origin | Licence | Notes |
| --- | --- | --- | --- | --- |
| Classic taxi body, doors, wheels, interior | 3D, procedural | written in `src/vehicles/taxi.ts` | original, ships with the project | boxes/extrusions, no external model |
| Test track, kerbs, cones, bumps, gantry | 3D, procedural | `src/world/track.ts` | original | |
| Asphalt, kerb, sand textures | 2D, procedural | generated at runtime on a canvas | original | no downloaded textures |
| Sky gradient, sun, haze | shader/procedural | `src/world/sky.ts` | original | |
| Engine, wind, tyre, horn, UI sounds | audio, procedural | `src/audio/engine.ts` | original | Web Audio oscillators/noise |
| Cairo font | font | Google Fonts CDN link | SIL Open Font License 1.1 | loaded from CDN, not bundled |

## Rules for future assets

- Only CC0, CC-BY, or public-domain sources (Poly Haven, ambientCG, Quaternius, Kenney, Sketchfab CC0/CC-BY, Freesound CC0, Mixamo).
- Each entry records: file, source URL, author, licence, and whether attribution is required.
- No paid assets, no assets with unclear provenance, no assets from other games.
- Nothing enters `public/` before it is registered here.
