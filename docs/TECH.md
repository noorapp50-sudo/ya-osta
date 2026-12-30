
## Instancing and level of detail (imported building)

`assets/blender/build_building.py` exports 12 material groups / ~5.2k triangles.
The game bakes every part's node transform into its geometry, then instances it
for at most 48 style-0 buildings within 150 m of the camera (refreshed every
0.3 s). Beyond that radius the procedural textured box is drawn instead, scaled
1.2% smaller so the two tiers never fight for the same depth.
Cost measured in the browser: 13 detailed buildings in view, ~130k triangles
for the drawn frame, 12 extra draw calls.
