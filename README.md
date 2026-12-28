# Starship Defense

The project folder, package name and save key keep the working title `aegis-line`.

A 3D tower defense of infantry guns against an insect swarm, for desktop and mobile browsers, built with Three.js, TypeScript and Vite.
Hold a desert outpost through 15 waves: five gun emplacements with three upgrade tiers, six kinds of alien insect from hatchlings to the queen,
an artillery strike, early-call bonuses, damage-boost nodes and three difficulties.

A second mode, **Siege** (stages 1 and 2: up to 200 bugs alive), defends a walled command building on open ground: ten waves from four burrows, walls the
player draws and repairs, and a swarm that walks round short detours and chews through the rest. Design in
`docs/superpowers/specs/2026-11-30-modo-cerco-design.md`.

The **campaign** crosses the colony in ten phases, a road and a wall by turns. Each phase opens with a way in on other ground (an approach sector with its own
mini boss) and ends in the main sector; the briefing also lets the player go straight to the front. Waves come in tides: within a tide the next wave arrives while
the last is still being fought, and the field empties only at the end of it, for repairs and a Field Orders card. Every phase brings a bug the ones before it did
not, a mini boss and a boss. Medals and challenges are worth skill points, spent in three branches (Assault, Engineering, Command) and free to redistribute; the
Commander is on the field in every phase, with a rifle, and opens supply crates. The pressure curve is one table, `src/game/stages/survival.ts`; the reasons and
the measured results are in `docs/superpowers/specs/2026-12-22-revisao-sobrevivencia-design.md`. The interface is in English, or in Portuguese from the settings.

Soldiers (one with the base, up to three more for 90 credits) act on their own: they hunt whatever bites the base or
gets into the yard, sortie through gates with no bug nearby to meet an arriving swarm, and climb the wall to fire
once it gets there. A fallen one returns after 20 s. Rules in `docs/superpowers/specs/2026-11-30-soldado-design.md`.

The desert, effects, sound and music are generated in code. Insects and turrets are textured models
(see Models). The look and the ballistics rules are set in `docs/art-direction.md`.

## Run

```
npm install
npm run dev        # http://127.0.0.1:5188
npm run build      # static files in dist/
npm run preview    # http://127.0.0.1:4188
```

`dist/` uses relative URLs, so any static host and any sub-path work.

## Models

### Insects

The twelve insects are Meshy AI models (image-to-3D, smart topology). The first six were generated from the crops in
`art/meshy/reference/`; the burrower, stalker, spitter, bloater, mender and howler from images made in Meshy too
(`art/meshy/previews/`, tasks in `art/meshy/tasks-2026-12-23.json`). The downloads are `art/meshy/<name>-source.glb`,
untouched for the first six and with 1k WebP textures for the others. `tools/blender/meshy_bug.py`
separates their legs, claws and wings, builds a near and a far detail level (the few-hundred-triangle level used by
the siege swarm is derived from the far one at load time, `src/render/bugModels.ts`) and shrinks the textures into
`src/assets/swarm/<name>/`. `tools/atlas_swarm.py` (needs Pillow) then packs them into the four atlases (4 x 3 cells) the game loads.
In the game a bug is one mesh whose legs move in the shader (`jointed`), except the detailed levels that cast a shadow:

```
blender --background --factory-startup --python tools/blender/meshy_bug.py
python tools/atlas_swarm.py
npx playwright test bugs towers
```

Without a Blender install, `pip install bpy==4.5.18` (Python 3.11) runs the same script: `python tools/blender/meshy_bug.py -- spitter`.
Add `-- queen flyer` to rebuild only those. The limb and eye selections in that script were measured on these
exact meshes, so a newly generated model needs its entry checked. The earlier hand-built, vertex-coloured swarm
is kept for reference (`tools/blender/bugs.py`, `art/bugs.blend`, `art/bugs-lowpoly.glb`) and is not used by the game.

### Turrets

The five turrets are Meshy models made from the renders in `art/meshy/reference/towers/`.
`tools/blender/meshy_towers.py` splits each into pad, turning head and recoiling barrel, packs one shared atlas into
`src/assets/towers/` and paints the Piercer's generated energy strips out. The ring and upgrade kit around each
pad are built in code (`src/render/models.ts`).

```
blender --background --factory-startup --python tools/blender/meshy_towers.py
```

### Base building

The siege command building is a Meshy model made from `art/meshy/reference/base-command.png` (task in
`art/meshy/base-tasks.json`). `tools/blender/meshy_base.py` scales it to the 3 x 3 base, shrinks its textures into
`src/assets/base/` and derives the lit windows. Walls, gates and watch posts are built in code (`src/render/structures.ts`).

```
blender --background --factory-startup --python tools/blender/meshy_base.py
```

### Soldier

The soldier is a Meshy model made from a firing-pose image of the sent picture (`art/meshy/reference/soldier.png`;
tasks in `art/meshy/soldier-tasks.json`). `tools/blender/meshy_soldier.py` cuts the legs off at the hips, builds a near and a
far level and writes `src/assets/soldier/`; walking, climbing and falling are posed in code (`src/render/soldiers.ts`).

```
blender --background --factory-startup --python tools/blender/meshy_soldier.py
```

## Controls

| Action | Mouse and keyboard | Touch |
| --- | --- | --- |
| Build | `1`-`5`, then click a pad | tap a tower, tap a pad, tap Deploy |
| Select, upgrade, sell, retarget | click tower, `U` `X` `T` | tap tower, use the panel |
| Start or call a wave | `Space` | Start wave button |
| Artillery strike | `Q`, then click | Strike, then tap |
| Speed 1x/2x/3x | `F` | speed button |
| Pause or cancel | `P`, `Esc`, right click | pause button |
| Camera | wheel zoom, drag or `WASD` pan, `R` reset | pinch, drag |
| Siege: wall | `6`, drag to draw a run; right-drag or `WASD` moves the view | Wall, drag a run, Deploy; two fingers move |
| Siege: repair (between waves) | `E` selected piece or everything | Repair / Repair all buttons |
| Siege: hire a soldier | `7` | Soldier card |
| Free camera | `C` or the camera button; drag orbits, right-drag or `WASD` moves, wheel zooms, `P` freezes, `Esc` exits | camera button; drag orbits, two fingers move and zoom |

## Checks

```
npm run balance                 # simulated players on every difficulty (argument: games per row)
node scripts/autotune.ts 6       # looks for the health factors of a phase (or a way in: 8-way-2) that meet its win-rate targets
npx playwright test visual      # desktop, portrait and landscape browser tests
npx playwright test playtest    # full campaign through real input (about half a minute)
npm run preview                 # then, in a second terminal:
$env:RELEASE_URL = 'http://127.0.0.1:4188/'; npx playwright test release
```

Browser tests use the installed Google Chrome. Set `PW_CHANNEL=chromium` to use Playwright's own build
after `npx playwright install chromium`.

Development builds accept `?debug` (tuning panel) and `?quality=high|low`. Production builds ship neither the
panel nor the test hooks.

## Layout

- `src/sim/` - rules at a fixed 60 Hz step, seeded, no Three.js; runs in Node. `combat.ts` is shared by the lane
  (`sim.ts`) and the siege (`siege/`; the soldiers move and fight in `soldiers.ts`, `orders.ts` sends them);
  `blows.ts` holds what each boss does besides being large
- `src/render/` - model loading and gait, instanced units, ballistics and effects, environment, post, camera
  (`buildings.ts` is the material of every construction: the phase's sky as light, relief, grime, contact shade;
  `sceneryLight.ts` gives rock, ground and pools the same light)
- `src/assets/`, `tools/`, `art/` - turret and insect models and their sources
- `src/ui/`, `src/audio/` - DOM HUD and Web Audio synthesis
- `src/game/` - input, state flow, saves, test scenarios
- `docs/design.md`, `docs/art-direction.md` - design brief, level plan, look and ballistics
