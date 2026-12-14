# Clearwater

Real-time, photoreal shallow water in a single HTML file. WebGL2, no libraries, no build step, no external assets.

**[Live demo](https://aureliengmz.github.io/clearwater/)** · drag to look around · tap the water

![Clearwater](media/landscape.png)

## Run

Open `index.html` in a browser, from disk or any static host. Nothing to install.

Open **Scene** to adjust water density, sun elevation, direction and exposure. Escape closes the panel. Rendering pauses in hidden tabs. After WebGL context restoration the page reloads, resetting interactive changes.

Needs WebGL2 with float render targets (`EXT_color_buffer_float`). Resolution adapts to keep the frame rate up.

| URL option | Effect |
| --- | --- |
| `?debug` | Frame rate, resolution, quality level |
| `?noglare` | Disable lens-diffraction glare |
| `?view=nopost` | Preview without post effects |
| `?view=glare` | Isolate diffraction glare on supported devices |
| `?t=5` | Freeze time at 5 s (screenshots) |
| `?t=5&frames=8` | Render 8 frames before stopping (positive integer, default 4) |
| `?yaw=0.5&pitch=-0.4` | Initial camera direction, radians |
| `?view=caus` | Show the raw caustics texture |

## Code map

Everything lives in `index.html`, in sections marked `/* ---- Name ---- */`:

| Section | What to tweak |
| --- | --- |
| Ocean spectrum (FFT), `src/simulation/` | `L` patch size, `DEPTH`, `TARGET_SLOPE` wave steepness |
| Interactive ripples, `src/simulation/` | `RN`, `RSIZE` simulation grid |
| Caustics, `src/lighting/` | `G` ray grid, `C` caustics resolution, `IORS` per-channel refraction |
| Main water shader, `src/shaders/water/` | Fresnel, absorption, seabed shading (GLSL) |
| Post / Lens diffraction glare, `src/postprocessing/` and `src/shaders/post/` | Bloom, glare, tone curve, grain |
| Camera & input | `elevation`, `azimuth` sun position, `VFOV` |
| Loop | Frame loop, adaptive quality |

The seabed texture is base64 in `<script id="pebbles-texture">` at the end of the file. To regenerate it: `python tools/make_pebbles.py` (numpy, scipy, pillow), then paste the base64 JPEG into that block.

## References

- Jerry Tessendorf, *Simulating Ocean Water*: FFT waves
- Evan Wallace, *WebGL Water*: refracted-grid caustics
- Inigo Quilez, *Texture repetition*: seabed tiling
- Marc Olano & Dan Baker, *LEAN Mapping*: distant highlights

## Credits

<a href="https://x.com/Aurelien_Gz"><img src="media/aurelien.jpg" width="20" height="20" alt=""></a> Made by [Aurélien](https://x.com/Aurelien_Gz) at
<a href="https://lumaris.works"><picture><source media="(prefers-color-scheme: dark)" srcset="media/lumaris-dark.svg"><img src="media/lumaris-light.svg" width="14" height="14" alt=""></picture></a> [Lumaris](https://lumaris.works).

MIT License, see [LICENSE](LICENSE).

## Development checks

Opening `index.html` still needs no build. For development use Node 22 and `npm ci`.
Edit modules in `src/` (options, vector math, scene, camera, pointer input, frame scheduling and WebGL helpers), then run `npm run build` to bundle `src/index.ts` into the standalone HTML with esbuild.
Edit panel markup, styles and event handlers in `src/ui/`. The build embeds `controls.html` and `styles.css` in the standalone file. UI tests use jsdom; Playwright checks panel layout at 320×480 and 1280×800 with the canvas hidden.
GLSL sources live under `src/shaders/`. Register program pairs in `src/shaders/index.ts`; the build embeds them as text without runtime fetches. Commit changed sources and the regenerated HTML together. `npm test` checks synchronization before running Vitest.

- `npm run coverage` measures extracted modules in `src/`, not the inline renderer or shaders.
- `npm run typecheck` and `npm run lint` check extracted code and tests.
- `npm run test:e2e` runs keyboard/reset and fixed-frame checks against the standalone file.
- `npm run test:visual` compares the canvas at 360×540, `?t=5&frames=1&noglare` and `?t=5&frames=3&noglare&tap=180,300`, plus raw caustics (`&view=caus` on the first frame).
  Use Linux x64 with the pinned Chromium and SwiftShader for the reference. On other
  platforms set `CHROMIUM_PATH` to a local Chromium executable; pixels may differ.
  Only regenerate with `npm run test:visual -- --update-snapshots` after reviewing changes.

Visual checks also cover glare enabled (`?t=5&frames=1&pitch=-0.32`) and the no-post view (`?t=5&frames=1&view=nopost&noglare`).
