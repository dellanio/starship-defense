# Performance pass, 2026-12-08

How the game was measured, what was found, what changed, and what is left. All numbers are from Playwright on Chrome with the real GPU
(ANGLE D3D11, Windows 11), desktop 1280×720 at DPR 1 (`high` quality) and the iPhone 13 profile at DPR 1.5 (`low` quality).
The display refreshes at about 165 Hz, so frame intervals arrive in steps of about 6 ms.

## The measured bottlenecks

| Area | Before | Cause |
| --- | --- | --- |
| First frame, production build, cold browser | desktop 7.1–7.8 s, phone 5.2–5.6 s | Main thread busy the whole time: ~57% waiting on ~50 shaders compiled one by one at the first frame, ~20% decoding and uploading WebP atlases, ~11% the reflection map (PMREM) |
| Briefing warm-up (and the new boot warm-up) | 76–82 programs per scene | `compileAsync` compiled against the screen (tone mapped, sRGB) while the scene is only drawn into the post buffer (linear): a second, never-used copy of every lit material |
| First seconds of play | 200–370 ms freezes | The shaders above compiling inside the first frames |
| CPU per frame, 200 bugs in a siege | ~12 ms busy (profiler on) | Diagnostics snapshot rebuilt every frame (~4%), all-pairs bug separation (~3%) |
| GPU per frame | 10–17 ms at 0.92 MP on desktop | Fill rate: half resolution cut GPU time by up to 70%. Full PBR ground (~2.7 ms), the scene's lights (each point light ~0.5–1 ms), bloom (~2 ms) |

Not a problem: no shader compiles once play is under way, no DOM or heap leak across six stage changes (420 elements, 14 MB after GC),
GPU geometries and textures stable across three laps of all nine stages, about two style passes and one layout per frame, all under 0.5 ms.

## Changes

1. **Shaders compiled ahead of time, for the right target** (`View.precompile`, `Game.prepare`, `main.ts`). The opening scene is compiled
   with `KHR_parallel_shader_compile` behind the loading screen, bound to the post buffer (`PostPipeline.sceneTarget`), and the briefing
   warm-up uses the same path. Boot 76 → 50 programs; phase 7 82 → 54.
2. **Atlases decoded off the main thread** (`render/atlasMap.ts`): `ImageBitmapLoader` with the same unpack settings three.js used for
   the `<img>` upload (no flip, no premultiplied alpha, no colour conversion), so the pixels are unchanged. Upload time at boot 1.5 s → 0.5 s.
3. **Live diagnostics** (`Game.createDiagnostics`): one object whose fields are read when something reads them, instead of a snapshot
   (tower list, sorted frame times) built and thrown away every frame. Adds `renderer.programs`.
4. **Bug separation early exit** (`SiegeSim.separate`): pairs farther apart than the widest possible reach on either axis are skipped
   before the exact test. Same pairs in the same order with the same arithmetic: a 3,000-step crowd run gives the identical state hash,
   about 40% faster.

## After

| Measure | Before | After |
| --- | --- | --- |
| First frame, cold, desktop (3 runs) | 7.1 / 7.8 / 7.8 s | 3.4 / 4.0 / 4.8 s |
| First frame, cold, phone (3 runs) | 5.2 / 5.5 / 5.6 s | 2.9 / 3.7 / 3.9 s |
| Freezes in the first 3 s of play | 230–270 ms + 80–120 ms | none over 70 ms |
| Briefing ready after the click (phase 2 / 5 / 8) | 2.4 / 1.8 / 1.6 s | 1.3 / 1.0 / 0.7 s |
| CPU busy per frame: siege 200 bugs / phase 10 / lane | 11.8 / 12.0 / 7.0 ms | 9.9 / 10.9 / 6.5 ms |

Guard: `tests/shader-warmup.spec.ts` keeps the boot and phase 7 shader counts under budget (fails at 76 with the old target).

## Left as they were, and why

- **GPU fill rate.** Real savings need a visible trade: lower DPR cap on `high` (1.75), smaller bloom buffer, or dropping the two
  muzzle-flash point lights that every lit material evaluates even when they are dark. The dynamic resolution already steps down to 65%
  when frames average over 20.5 ms. Left for a decision on looks.
- **Reflection map and sky at boot (~1 s).** Both render inside the `View` constructor and compile their own shaders synchronously.
  Starting the renderer while the 19.7 MB of models download would hide this behind the network; it needs a boot restructure.
- **Download size.** Every tower division, bug and the base load before the first frame (19.7 MB, 51 requests). Loading the divisions a
  stage does not use later, or moving the atlases to KTX2, would cut both the wait and the GPU upload.
- **Phase 2 deploy.** One ~240 ms frame remains when the first siege of a session starts (was ~360 ms).

## Suite

Full Playwright run on desktop, phone and landscape: 1124 passed. The 16 campaign-flow failures in that run were the boot screen logging "Failed to fetch" when a test reloads the page mid-load (the downloads are aborted by the reload). `main.ts` now stays quiet while the page is unloading; campaign-flow then passed 58/58 on all three projects.

## Follow-up 2026-12-09: lighter GPU frame on phones

Approved by the user: phones only (the `low` tier: touch screens with a short side under 900 px). Desktop is unchanged.

- Resolution cap 1.5 -> 1.25 device pixels per CSS pixel (`View.resize`).
- Bloom buffer 0.5 -> 0.35 of the drawing size (`PostPipeline.setSize`).

GPU time of the post chain, iPhone 13 profile, median (ms):

| Stage | Before | After |
|---|---|---|
| mine | 7.2 | 4.4 |
| plateau | 7.1 | 4.8 |
| nest | 6.8 | 4.8 |

Also measured, not shipped: turning MSAA off saves ~45% but leaves visible stair steps on the pad grid edges. Pinned by `tests/phone-quality.spec.ts`. Phone and landscape suites: 271 passed, and the one rotor-timing flake (aircraft-render) passed 6/6 on rerun.
