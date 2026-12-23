# Clearwater

[Roadmap](ROADMAP.md) · [Architecture](docs/ARCHITECTURE.md) · [GitHub research](docs/GITHUB-RESEARCH.md)

Real-time, photoreal shallow water in a single HTML file. WebGL2, no libraries, no build step, no external assets.

**[Live demo](https://aureliengmz.github.io/clearwater/)** · drag to look around · tap the water

![Clearwater](media/landscape.png)

## Run

Open `index.html` in a browser, from disk or any static host. Nothing to install.

Open **Scene** and choose Lagoon, Dawn or Swell, or adjust individual controls. Escape closes the panel; H hides and restores the whole interface.

- **Water** — density, turquoise tint, wave height and speed, ripple strength.
- **Light** — sun elevation and direction, exposure, caustic contrast and bloom. Low sun angles warm the light and sky.
- **Sky** — Rise, Noon, Dusk and Night turn the camera toward the horizon. Drag Scene time or enable Auto cycle (30–600 seconds per day, default 120). Turn off Time of day to return to manual sun angles. Cloud cover works in both modes. The sun and moon follow stylized arcs, not a geographic ephemeris.
- **Display** — choose quality, custom scale, glare and the performance monitor. Apply rebuilds GPU resources without navigating, restarting transient ripples. Display options are reflected in the URL when supported.
- **Save PNG** captures the next rendered frame without the interface. Fullscreen depends on browser and embedding permissions.

Water, light and sky settings are saved locally where available. Export/import them via JSON under Display. Older files without sky settings still work. Reset scene restores the sliders, not display preferences. Fixed-time captures bypass local storage.

Rendering pauses in hidden tabs. After WebGL context restoration the renderer rebuilds GPU resources without navigating. Camera angles and scene controls persist; simulation time and ripples restart.

Needs WebGL2 with float render targets (`EXT_color_buffer_float`). Resolution adapts to keep the frame rate up.

| URL option                              | Effect                                                                                        |
| --------------------------------------- | --------------------------------------------------------------------------------------------- |
| `?hour=0&clouds=20&pitch=0`             | Moonlight. Decimal hours in [0,24), cloud cover 0–100 percent.                                |
| `?hour=17.5&clouds=52&yaw=1.14&pitch=0` | Sunset with moving clouds                                                                     |
| `?debug`                                | Frame timing, resolution, live texture storage estimate and GPU pass timings                  |
| `?quality=low`                          | 50% render scale, 128² single-pass caustics grid, 512² caustics texture, no diffraction glare |
| `?quality=medium` / `high` / `ultra`    | Lock render scale to 72% / 90% / 100% respectively                                            |
| `?quality=custom&scale=0.8`             | Lock render scale to a value from 0.42 to 1; combine with `&noglare` if desired               |
| `?noglare`                              | Disable lens-diffraction glare                                                                |
| `?view=nopost`                          | Preview without post effects                                                                  |
| `?view=glare`                           | Isolate diffraction glare on supported devices                                                |
| `?t=5`                                  | Freeze time at 5 s (screenshots)                                                              |
| `?t=5&frames=8`                         | Render 8 frames before stopping (positive integer, default 4)                                 |
| `?yaw=0.5&pitch=-0.4`                   | Initial camera direction, radians                                                             |
| `?view=caus`                            | Show the raw caustics texture                                                                 |

## Profiling

Use `?debug&quality=low` for a lower-cost preview. Without a quality override the default is adaptive resolution (`?t` snapshots use full resolution). Scales apply after the device pixel ratio is capped at 2. Low uses the green refractive index for all channels, trading chromatic fringes and fine caustic detail for less GPU work. Other profiles retain RGB dispersion.

`?debug` samples GPU passes every seventh frame when `EXT_disjoint_timer_query_webgl2` is available and the previous batch has finished. Rows show the last completed sample per pass, not a frame total. A dash means no result yet (idle, disabled, pending or disjoint). Short frozen captures may stop before any timings arrive. Live FPS uses elapsed wall time, not the simulation's capped timestep. The texture estimate includes mip levels but excludes buffers, canvas and driver overhead. No timer queries are issued outside debug mode.

## Code map

`index.html` is generated. Edit the source files below and rebuild instead of editing the bundle. The application starts in `src/main.ts`; `src/app/` owns initialization, resource lifetime, resizing and the water pass.

| Section                                                                      | What to tweak                                                                   |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Ocean spectrum (FFT), `src/simulation/`                                      | `L` patch size, `DEPTH` in `src/app/renderer.ts`, `TARGET_SLOPE` wave steepness |
| Interactive ripples, `src/simulation/`                                       | `RN`, `RSIZE` simulation grid                                                   |
| Caustics, `src/lighting/`                                                    | `G` ray grid, `C` caustics resolution, `IORS` per-channel refraction            |
| Main water shader, `src/shaders/water/`                                      | Fresnel, absorption, seabed shading (GLSL)                                      |
| Post / Lens diffraction glare, `src/postprocessing/` and `src/shaders/post/` | Bloom, glare, tone curve, grain                                                 |
| Camera & input                                                               | `elevation`, `azimuth` sun position, vertical FOV via Scene → Camera            |
| Loop                                                                         | Frame loop, adaptive quality                                                    |

The build embeds `src/assets/bed.jpg` as a data URL. To regenerate it, run `python tools/make_pebbles.py` (numpy, scipy, pillow), copy `pebbles.jpg` to `src/assets/bed.jpg`, then rebuild.

## References

- Jerry Tessendorf, _Simulating Ocean Water_: FFT waves
- Evan Wallace, _WebGL Water_: refracted-grid caustics
- Inigo Quilez, _Texture repetition_: seabed tiling
- Marc Olano & Dan Baker, _LEAN Mapping_: distant highlights

## Credits

<a href="https://x.com/Aurelien_Gz"><img src="media/aurelien.jpg" width="20" height="20" alt=""></a> Made by [Aurélien](https://x.com/Aurelien_Gz) at
<a href="https://lumaris.works"><picture><source media="(prefers-color-scheme: dark)" srcset="media/lumaris-dark.svg"><img src="media/lumaris-light.svg" width="14" height="14" alt=""></picture></a> [Lumaris](https://lumaris.works).

MIT License, see [LICENSE](LICENSE).

## Development checks

Opening `index.html` still needs no build. For development use Node 22.12+ (22.x), 24.x or 26+ and `npm ci`.
Run `npm run dev` to serve the standalone page on port 8000 (override with `PORT`). Changes under `src/` rebuild automatically; refresh the browser to see them.

`npm run build` generates `index.html` from `src/template.html`, the UI, the bed texture and the `src/main.ts` bundle. No previous output is needed.
Edit panel markup, styles and event handlers in `src/ui/`. The build embeds `controls.html` and `styles.css` in the standalone file. UI tests use jsdom; Playwright checks panel layout at 320×480 and 1280×800 with the canvas hidden.
GLSL sources live under `src/shaders/`. Register program pairs in `src/shaders/index.ts`; the build embeds them as text without runtime fetches. Commit changed sources and the regenerated HTML together. `npm test` checks synchronization before running Vitest.

- `npm run coverage` enforces 99% minimum lines, statements, functions and branches across `src/` TypeScript, not GLSL execution.
- `npm run test:build` checks reproducibility, template validation and recovery after a broken edit. `npm run dev` keeps serving the last good page on rebuild errors.
- `npm run typecheck` and `npm run lint` check extracted code and tests.
- `npm run test:e2e` runs keyboard/reset and fixed-frame checks against the standalone file.
- `npm run test:visual` compares the canvas at 360×540, `?t=5&frames=1&noglare` and `?t=5&frames=3&noglare&tap=180,300`, plus raw caustics (`&view=caus` on the first frame).
  Use Linux x64 with the pinned Chromium and SwiftShader for the reference. On other
  platforms set `CHROMIUM_PATH` to a local Chromium executable; pixels may differ.
  Only regenerate with `npm run test:visual -- --update-snapshots` after reviewing changes.

Visual checks also cover glare enabled (`?t=5&frames=1&pitch=-0.32`) and the no-post view (`?t=5&frames=1&view=nopost&noglare`).

### Weather

Open **Scene → Weather** and choose Clear, Cloudy, Rain, Storm or Mist. Presets set cloud cover without changing the Sky clock. Adjust wind strength and bearing, rain and fog independently. Lightning is opt-in: a soft pulse every 12 seconds, off in every preset. Try `?weather=storm&pitch=-0.23` or `?weather=mist&hour=6.5`. An explicit `clouds` value overrides the preset.

Gusts drive wave amplitude, ocean displacement, cloud drift and rain slant. Screen-space streaks and GPU ripple impacts share intensity, not individual particle positions. Impacts are seeded per simulation step and keep the local ripple solver awake even without taps. Older scene files load with calm weather.

### Drawing and floating leaves

Hold **Shift** while dragging, or enable **Scene → Water → Draw ripples on drag** for touch or mouse. The gesture mode locks on pointer down. The solver joins consecutive projected positions with a softened line impulse; holding still adds no further impulses. Turn drawing off to rotate the camera again.

**Floating leaves** controls procedural leaf density (0–100%, off by default). Try `?leaves=35&weather=cloudy`. The blades drift with wind and a slow current, and respond to the surface slope. They are shaded in the existing water pass, not simulated rigid bodies. Both Water controls are saved with the scene.

### Underwater light and bubbles

In **Scene → Water**, adjust **Rising bubbles** (0–100%), **Suspended particles** (0–200%) and **Sun shafts** (0–100%). Try `?bubbles=55&particles=140&rays=35`. Reset and older saves use 0%, 100%, 0% respectively, preserving the original suspended specks.

Bubbles are procedural lenses in rising layers, not simulated air volumes. The shaft shader samples the caustics map along the refracted view ray, attenuating sunlight with distance, cloud cover and water density. Both effects run in the water pass with no extra render targets. Each uses 2 layers/samples below 65% render scale, 4 below 85%, otherwise 6. The existing three particle depths remain independent of quality.

### Soundscape

Open **Scene → Sound → Enable sound** to create a Web Audio context. Start at a low master volume. Five independent faders control waves, rain, wind, drops and thunder. Wave height and speed shape the surf, weather drives rain and gusts, and taps or drawn ripples trigger short tones. Thunder follows a lightning pulse by 1.8 seconds; **Weather → Lightning flashes** is off by default, including for Storm.

All sounds use locally generated noise, filters and oscillators. No audio files or requests are needed. The mix is session-only and separate from scene JSON. Hiding the page suspends playback; turning sound off or losing the graphics context releases audio. Changing display quality reuses the existing audio graph.

### Cinematic camera

Open **Scene → Camera**. Choose Surface, Overhead, Horizon or Classic for a smooth change of height and pitch, or set vertical field of view from 35° to 115° (default 64°). The same projection is used for ripple picking. Panorama turns slowly; Ambient also varies height, pitch, daylight (120-second cycle) and weather between clear and rain. Ambient temporarily overrides sky and weather without overwriting the manual setup. A normal press on the canvas returns control to you. Drawing gestures pause the camera instead.

Scene and weather presets ease into their new values over two seconds. Enable **Hide UI when idle** and close the panel to hide controls after four seconds. Move the pointer, touch the screen or press a key to wake them. Camera controls are session-only. Reset scene restores the classic camera and disables idle hiding.

### Seabed and camera travel

**Scene → Water → Seabed** chooses the original Coastal mix (`?bed=mixed`), shallow Rippled sand (`?bed=sand`), River stones (`?bed=river`) or Fractured rock (`?bed=rock`). The new beds use world-space relief for the refracted ray intersection and direct light orientation. Caustics are reprojected from the reference plane to local depth, not retraced per stone. The selection persists in scene JSON; older saves default to Coastal mix.

Use **W/S** to move forward/back and **A/D** to strafe relative to the viewing direction. Drag to turn while moving. Speed eases in and out, up to 1.35 m/s in manual mode. **Scene → Camera → Glide** travels along a slow curved path without a keyboard; Ambient also drifts. Drawing pauses travel. Reset scene returns to the starting position. Try `?bed=sand&pitch=-1.08`, then enable Glide to watch light move over the ridges.

### Rocky shoal

Under **Scene → Water**, raise **Boulder height** to 100% to expose a group of ten rocks in front of the starting camera. Lower the slider to submerge the outcrop. **Seagrass** controls the density of rooted, swaying blades independently. Both controls default to zero and work with all four beds. For a close view, reset the camera and try `?bed=sand&boulders=100&grass=65&pitch=-0.7`.

The renderer intersects clipped ellipsoids in world space for the direct, reflected and refracted rays. Soft shadows use the enclosing ellipsoids; sediment is a material blend, not transported grains. Seagrass uses two sets of submerged ribbons with wind-modulated sway.

### Shoreline physics

The 7 m local ripple window uses the same seabed and clipped stone geometry as the water pass. A vertical probe measures depth from mean water level. The velocity update weights each shared cell face by the shallower depth, capped at 1.2 m. Dry faces have zero normal flux, so tap and rain ripples reflect and travel around emergent rocks. A submerged ledge slows them rather than acting as a wall. This approximation applies to the local solver, not the offshore FFT spectrum.

The two existing ping-pong textures store height, velocity, depth and foam. With boulders raised, ocean slopes and local impacts feed short-lived foam near the waterline; exposed rock shading follows the changing wave height. For a clear demonstration, set **Boulder height** to 100%, lower **Wave height**, and draw a ripple toward a rock. The GPU regression in `tests/e2e/shore.spec.ts` reads the floating-point field directly to check wall flux, depth response, dry cells and foam decay.

### Diving

**Scene → Camera → Dive** descends to −0.62 m; **Look up** widens the vertical FOV to 112° and points toward Snell’s window. **Classic** restores the normal view and 64° lens. Hold **Q** to descend or **E** to ascend, or move **Camera height** between −1.5 and 4 metres. The height is relative to mean water level; the rendered lens is kept above the local bed and rocks. Try `?height=-0.6&pitch=1.55&fov=112&bed=river` or `?height=0&pitch=0&boulders=100`.

A finite near plane samples the wave height across the lens during entry. Underwater, the shader traces the bed directly or follows one internal reflection at the moving ceiling. Fresnel transmission reveals the sky inside the critical angle. Entry bubbles and the optional audio low-pass use the nominal camera height, not a GPU readback; passing wave crests do not repeatedly trigger bursts. Sound remains opt-in.

### Coast and surf

In **Scene → Water**, increase **Shore proximity** to bring a curved beach into view ahead and to the right. Zero keeps the original open water. Try `?shore=100&bed=sand&pitch=-0.4` for the wash line, `?shore=72&height=.43&pitch=-.1&yaw=-.42&boulders=92` for a view along the rocky coast, or `?shore=84&height=-.27&pitch=.08&yaw=.35` from below. The setting is stored with the scene; old saves default to zero.

The beach slope blends into the selected seabed. The camera, local ripple grid, underwater rays, direct view and reflections share the terrain profile. An animated nearshore swell and foam follow Wave height and Wave speed. Darker damp sand, rock and scrub break up the slope inland. This is a procedural approximation: the ripple solver uses the mean shoreline, not a moving wet/dry fluid boundary or sediment transport.

### Coastal vegetation and shadows

With **Scene → Water → Shore proximity** above zero, **Coastal vegetation** adjusts the density of pines, scrub and dune grass (72% by default). Set it to zero for a bare coast. This is independent of submerged **Seagrass**. Try `?shore=77&vegetation=95&pitch=-.19&yaw=.08&hour=16.7&weather=cloudy&clouds=12&bed=sand` for an afternoon view. Wind bends crowns and grass more strongly than their roots.

`src/simulation/vegetation.ts` draws eight seeded silhouettes into one 1024×512 mipmapped texture, created on first use and released with the WebGL session. These are textured strips anchored to the terrain, not individual 3D branches. The same placement and wind function supplies the shore view, water reflections, refracted view from below, and sunlight occlusion. Direct light on land and the shallow bed also accounts for terrain and rock shadows. Small pebbles and shell fragments are shaded into the strand line above the wash.

### Compatibility startup

Live Windows sessions now default to Lagoon (`?lagoon`), with detailed seabeds, weather, reflection and refraction but no shoreline traversal or underwater life. `?safe` starts the minimal shader. `?full` forces the complete scene and may stall some drivers. Display → Water shader → Switch shader changes the current session only. Reload restores the URL mode. Lagoon optics update live and are independent of scene JSON. `?caustics=eco` and `?caustics=rgb` override the quality profile.

Lagoon → Display → **Bed relief** adjusts reconstructed floor normals; **Submerged rocks** adds four visual-only submerged stones with soft contact shading (off by default). These do not activate Full's obstacle physics. Try `?lagoon&bed=sand&pitch=-.55&reef=90&relief=110`. Other live optics can be initialized with `mirror`, `spark`, `detail`, `shelf`, `scatter`, and `grain` in percent.

### Full renderer threading

Live Full uses a dedicated Web Worker with WebGL2 on an OffscreenCanvas when available. The standalone HTML embeds the worker; it needs no additional URL or server. The UI retains input, camera, controls, audio and PNG export. It submits at most one frame at a time, presents transferred ImageBitmaps and terminates the worker on shader changes or disposal. A failed worker resets the session to Safe. Browsers without worker/bitmap support, fixed-time screenshots and `?main&full` use the same engine on the main thread. A worker isolates JavaScript and driver calls, not a GPU reset or browser-wide graphics process stall.

**Display → Frame limit** applies immediately without a renderer restart. `?fps=30`, `60`, `90` or `120` sets an upper target, subject to display refresh and available throughput; unspecified means uncapped. The monitor shows the thread, cap and rolling P95/max intervals over up to 120 live frames. These are frame submission intervals, not GPU timer readings. Auto samples readiness before intentional pacing waits. Fixed-time reference frames bypass the cap.

### Share a configuration

Scene → Display → Copy JSON copies the current controls and opens a text editor for manual copying if clipboard access is blocked. Edit / Load JSON opens the editor or loads its contents when visible. Export / Import JSON use the same v2 format; original scene files still load. Review the selected shader and press Apply display settings separately. FPS and optics are live. The snapshot includes camera position and orientation, not animation phase, GPU buffers or audio activation. It records selected controls, not effective adaptive resolution. No upload is required.

### Inspect GPU resource ownership

Enable Performance monitor, apply Display settings and wait for the first stats update. Copy performance JSON includes `resources` from the latest profiler sample for this renderer session. For each WebGL object type, `created`, `deleted`, `live` and `peak` describe handles issued and released by the application. Shader deletion can be deferred by the driver. `textureBytes` and `peakTextureBytes` estimate allocated texture storage including mip levels, not total VRAM, driver overhead, the default framebuffer or transferred bitmaps. A resize may temporarily hold both old and new targets. Compare live counts at the same resolution after warmup, not cumulative allocations. The diagnostic context wrapper is disabled outside monitor mode.

### Reproducible pass benchmarks

Run `npm run build` then `npm run bench` (or `npm run bench -- sand rocks rgb`). `SAMPLES=5 npm run bench` measures five additional frames after the first, stored separately. Requires Chromium as in the browser tests. The report overwrites `test-results/benchmark.json`; copy it before running Playwright or another benchmark. It records the build hash, browser version, scene queries, raw milliseconds, medians and paired differences (variant minus baseline). Use identical environments and repeat runs, preferably reversing scene order. `npm run bench -- sand cloudy` additionally compares the clear-sky Water pass with 80% cloud cover.

Each case uses a fresh page, initial time 5 s, main thread, 480×270 viewport, Low 240×135 drawing buffer, SwiftShader. Cases: `sand`, `rocks`, `hybrid`, `rocksAway`, `hybridAway`, `beach`, `plants`, `rgb`, `dive`, `lagoon`, `reef`, `frozenRGB`. `rocksAway`/`hybridAway` turn the camera 180° from the shoal to measure the empty-frustum fallback. The camera and lighting stay fixed; the wave clock advances by 1/60 s before the 0.9 spectrum multiplier except in `frozenRGB`, which tests reuse. Do not compare cached timings to moving-water runs as an animation speedup. The harness injects synchronous readbacks between profiler boundaries **only in the temporary page**. Measurements include JS, driver work and synchronization, not pure GPU time or interactive FPS. `first` is the first rendered callback, not page startup. `setup` precedes FFT; omitted passes did not run. Rocks, coast and plants are part of Water; compare paired scenes rather than interpreting differences as isolated shader timings. RGB also changes grid and texture sizes. Low excludes lens glare. Never compare timings with different drawing buffers as if equivalent.

`npm run bench -- rocks rocksEdit` compares a steady rock setting with depth invalidation on every sampled frame (`95` down to `76`, repeating). Only the temporary benchmark page changes the slider. The timed callback excludes dispatch of the input event; it measures rendering, not UI latency. The ripple solver uses a vertical intersection of the ellipsoid and its four upper clipping planes. Keep plane Y coefficients positive. Camera, reflection and refracted rays still use the general solver. Both programs derive their stone data and bounds from `src/simulation/shoal.ts`.

### Geometry prototype

`npm run bench:geometry` writes `test-results/geometry.json`. It compares direct analytical rock hits (`analytic`), rasterization of all ten meshes (`all`) and conservative ellipsoid/frustum rejection (`culled`). Each path uses the same granite and two HDR outputs. It measures synchronized SwiftShader wall time (ms), including target setup/clear and one pixel readback, not Full frame rate. Nine samples after two warmups per path, alternating order, two resolutions, LOD 4/5 and adaptive LOD 2–5, and three views. `triangles` counts the submitted triangles in the culled path. The analytic baseline shares the target via an empty geometry pass. No refraction, reflections, water shading or GPU timer queries. The isolated benchmark runs outside the standalone app.

### Experimental hybrid granite (opt-in only)

The GPU regression compares diagnostic mask and RGB output at three combinations of wave phase and camera pitch (180 × 135). At half-resolution geometry and a two-step screen-depth search, the mask highlights 5.2–6.1% of pixels; RGB mean absolute error is 0.073–0.078 of 255, with P95 at 0/255 (at least 95% of pixels are identical) in all three captures. A six-frame deterministic sequence also remains at P95 0/255 while the Full reference changes by 1,402 pixel-channel values from first to last frame. An eight-frame controlled sweep toward the horizon and back gives MAE 0.039/255 and P95 0/255 between Full and Hybrid. A 40-frame Q-key descent from the 1.55 m surface camera through the waterline (10 frames sampled) gives MAE 0.031/255 and P95 0/255; the Full image changes at 24,300 pixels between above-water and submerged samples. These are small fixed scenes, not a general accuracy guarantee. Two SwiftShader runs measured Hybrid totals of 410–427 ms versus analytic Full at 349–354 ms; the Geometry pass itself is 6.0–6.3 ms. The sample is noisy, but the whole-frame path is still slower. Half-resolution geometry is an opt-in tradeoff, not a default quality change.

Compare `?full&quality=low&bed=sand&boulders=95&pitch=-0.7` with the same URL plus `&hybrid` or `&hybrid=mask` (green highlights accepted material samples, affected by lighting and bloom). Add `&t=5&frames=1` for reproducible main-thread captures. Remove `hybrid` and reload to disable. `npm run bench -- rocks hybrid` compares the regular paths; `npm run bench -- rocksAway hybridAway` measures a camera facing away from the shoal. The depth buffer proposes an object ID; one exact analytic ellipsoid test validates that candidate. If frustum culling reports zero visible stones, the renderer marks the mesh unavailable to the water shader so it skips depth-buffer sampling entirely. Any ambiguous or off-screen case uses the original full analytic search. It remains opt-in and has not demonstrated a whole-frame speedup. Only above-water cameras viewing submerged rocks use the experimental material. Safe and Lagoon do not allocate the mesh pass.
