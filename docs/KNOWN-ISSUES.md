
## 2026-12-30 05:25 — imported building: fixed, still short of the bar

Fixed this round:
- Parts of the imported GLB were collapsing to the building origin (a node
  transform was dropped when the geometry was instanced). Every part's world
  transform is now baked into its geometry before instancing.
- Level of detail: the detailed model is instanced only for the 48 nearest
  style-0 buildings inside 150 m; the textured box stays as the far tier.

Still open (next pass on the asset):
- Facade plaster reads almost white in the afternoon sun; needs a warmer tone
  and a roughness/colour break-up map instead of one flat material.
- Balcony slabs and parapets read as flat white slabs; need an underside shade,
  edge trim and railing that reads at 50 m.
- Glass is too uniform; needs variation (curtains, open windows, lit rooms) so
  the elevation does not look like a grid of identical panes.
- Only style 0 (386 of ~1247 buildings) uses the model. The other seven styles
  are still painted-window boxes and are the main remaining placeholder.
