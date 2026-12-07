# Tower reference images (user-supplied, 2026-12-06)

One image per tower of the 20-tower catalog (docs/tower-catalog.md). Sent as 1..20; renamed here to `<catalog number>-<slug>`.
Mapping was made by looking at each image: confirm it if any is wrong.

| Catalog | Tower | File | Background |
|---|---|---|---|
| 1 | Sentinel HMG | 01-sentinel-hmg.webp | baked checkerboard |
| 2 | Flak 360 | 02-flak-360.webp | baked checkerboard |
| 3 | Disc launcher | 03-disc-launcher.webp | baked checkerboard |
| 4 | Polymer / acid | 04-polymer-acid.webp | baked checkerboard |
| 5 | Cryo emitter | 05-cryo.webp | solid black |
| 6 | Howitzer | 06-howitzer.webp | baked checkerboard |
| 7 | Sniper railgun | 07-railgun.webp | solid grey |
| 8 | Mortar | 08-mortar.webp | baked checkerboard |
| 9 | Vulcan gatling | 09-vulcan.webp | baked checkerboard |
| 10 | Drone fighter-bomber (a jet) | 10-drone-jet.jpg | solid grey |
| 11 | Gunship (tilt-rotor) | 11-gunship.webp (1200x896) | solid black |
| 12 | Incinerator | 12-incinerator.webp | solid black |
| 13 | Plasma laser | 13-plasma-laser.webp | baked checkerboard |
| 14 | Optical turret | 14-optical.webp | baked checkerboard |
| 15 | Tesla / EMP | 15-tesla.webp | solid grey |
| 16 | Overclock / chemical | 16-overclock.webp | solid white |
| 17 | Ore extractor | 17-extractor.webp | baked checkerboard |
| 18 | Mine seeder | 18-mine-seeder.webp | solid grey |
| 19 | Radar | 19-radar.webp | solid black |
| 20 | Combat engineer | 20-engineer.webp | baked checkerboard |

All are RGB with no alpha. "Baked checkerboard" means the transparency grid is real pixels, not transparency: remove that background before image-to-3D, or the grid can leak into the mesh/texture.

## 3D models (Meshy) - generated 2026-12-06

All 20 generated and downloaded: `image-to-3d create --model-type standard --should-texture true --enable-pbr true --texture-resolution 4k`,
30 credits each, 600 in total (balance 1550 -> 950). The 11 checkerboard images were cleaned first with `tools/clean_checker.py`
(RGBA PNG, background removed by border flood fill; a few thin fringes remain at some barrel ends and the engineer's roof window
still shows a grey patch); the 9 solid-background ones went in as RGB PNG. Task ids and inputs: `models/TASKS.md`.
Thumbnails: `models/previews/` (contact sheet `_contact.png`).

Raw GLBs are in `models/glb/` (gitignored, 2.5 GB): 1.1 to 4.6 million triangles and three 4k textures each, bounding box normalised to 2 units.
They are source material only. Before any tower goes into the game it needs the Blender pass (decimate to a few thousand triangles, split into
base / head / barrel, bake onto the shared atlas; see `tools/blender/meshy_towers.py`).

Known: the plan allows 10 queued tasks at once (HTTP 429 `NoMorePendingTasks` beyond that, nothing charged), so submit in batches of 10.
Colour fidelity is partial (the cryo emitter lost its olive plates and frost), which does not matter if the game atlas replaces the colour.

## Card icons - 2026-12-07

`tools/make_tower_icons.py` cuts these images into the build-card and inspector pictures, `src/assets/icons/towers/<kind>.webp`:
160 px square, lossy WebP with alpha, 6-10 KB each (21 files, about 166 KB). File names are tower kinds (`incin` and `mines` as the plan
names them), so a kit's new tower shows its picture the moment its kind exists. The eleven checkerboard towers use their `clean/` cut; the nine
solid ones are cut by fitting the shaded backdrop from the picture's outer ring, and the jet by GrabCut (light wing tips on light grey, plus a
cast shadow). The Ricochet (`arc`, outside the catalog) comes from `art/meshy/reference/towers/render-ricochet/image_0.png`.
Known: the jet keeps a faint shadow under its left wing, and the Ricochet's muzzle mouth is cut open (its inside is the backdrop's black).
Re-run the script after replacing an image: `python -I tools/make_tower_icons.py --sheet <preview.png>`.
