import { atlasWidth, atlasHeight, growCoast } from "../simulation/vegetation";
import { beds } from "../ui/waterEffects";
import type { WeatherFrame } from "../simulation/weather";
import type {
  cameraBasis,
  createDevice,
  createCaustics,
  createRipples,
  createOcean,
  mountUI,
} from "../index";
import type { resourceScope } from "../webgl/resources";
import { shaders, bareCoast, compactWater, lagoonWater } from "../shaders";
export const DEPTH = 1.6;
type Device = ReturnType<typeof createDevice>;
export function createWaterPass(
  device: Device,
  scope: ReturnType<typeof resourceScope>,
  fullscreen: () => void,
  ocean: ReturnType<typeof createOcean>,
  ripples: ReturnType<typeof createRipples>,
  getCaustics: () => ReturnType<typeof createCaustics>,
  pebTex: WebGLTexture,
  initialShore: number,
  initialVegetation: number,
  mode: string,
) {
  const { gl, bindT, target } = device;
  const { surfRT, L } = ocean;
  // Specialize away terrain searches for open water. Compile the alternate
  // program only if the user crosses the shoreline toggle during this session.
  const cache: Partial<
    Record<"water" | "coast" | "sand", ReturnType<typeof scope.prog>>
  > = {};
  const failed = new Set<string>();
  const completion =
    mode === "full"
      ? gl.getExtension("KHR_parallel_shader_compile")?.COMPLETION_STATUS_KHR
      : undefined;
  type Key = keyof typeof cache;
  let pending: { key: Key; job: ReturnType<typeof scope.link> } | undefined;
  const status = document.getElementById("activeShader")!;
  function fail(key: Key, error: unknown) {
    if (gl.isContextLost()) throw error;
    console.warn("Shader unavailable: " + key, error);
    failed.add(key);
    if (key === "water") mode = "safe";
  }
  function prepare(shore: number, vegetation: number) {
    if (pending) {
      const { job, key } = pending;
      if (!gl.getProgramParameter(job.p, completion!)) return false;
      pending = undefined;
      try {
        cache[key] = job.finish();
      } catch (error) {
        job.dispose();
        fail(key, error);
      }
    }
    if (mode === "lagoon" && !cache.water) {
      try {
        cache.water = scope.prog(...lagoonWater);
      } catch (error) {
        fail("water", error);
      }
    }
    if (mode === "full") {
      for (const key of ["coast", "sand", "water"] as const) {
        if (
          (key !== "water" && shore <= 0) ||
          (key === "coast" && vegetation <= 0) ||
          failed.has(key)
        )
          continue;
        const variant = key === "sand" ? bareCoast : shaders[key];
        try {
          if (!cache[key] && completion !== undefined) {
            pending = { key, job: scope.link(...variant) };
            status.textContent = "Preparing Full · " + variant[2] + "…";
            return false;
          }
          cache[key] ??= scope.prog(...variant);
          break;
        } catch (error) {
          fail(key, error);
        }
      }
    }
    if (mode === "safe") cache.water ??= scope.prog(...compactWater);
    return true;
  }
  function program(shore: number, vegetation: number) {
    if (shore > 0 && mode === "full")
      return (
        (vegetation > 0 ? cache.coast : undefined) ?? cache.sand ?? cache.water!
      );
    return cache.water!;
  }
  function resolveShore(shore: number, vegetation: number) {
    return program(shore, vegetation) === cache.water ? 0 : shore;
  }
  let atlas: WebGLTexture | undefined;
  function plants() {
    if (!atlas) {
      atlas = scope.tex(atlasWidth, atlasHeight, gl.SRGB8_ALPHA8, {
        mip: true,
      });
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        atlasWidth,
        atlasHeight,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        growCoast(),
      );
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    return atlas;
  }

  const optics = Array.from(
    document.querySelectorAll<HTMLInputElement>("#optics input"),
  );
  const supportsRocks = () => mode === "full";
  let active = "";
  function ready(shore: number, vegetation: number) {
    if (!prepare(shore, vegetation)) {
      active = "";
      return false;
    }
    if (active !== mode) {
      active = mode;
      status.textContent = "Active: " + mode;
      (document.getElementById("boulders") as HTMLInputElement).disabled =
        !supportsRocks();
    }
    return true;
  }
  // Start asynchronous work only after framebuffer allocation and uploads;
  // synchronous WebGL queries queued behind linkProgram can otherwise stall.
  if (completion === undefined) ready(initialShore, initialVegetation);
  function render(
    hdrRT: ReturnType<Device["rt"]>,
    B: ReturnType<typeof cameraBasis>,
    t: number,
    {
      SUNV: manual,
      density,
      seabed,
      tint,
      caustic,
      clouds,
      leaves,
      boulders,
      shore,
      vegetation,
      waves,
      grass,
      bubbles,
      particles,
      rays,
    }: ReturnType<typeof mountUI>["state"],
    sky: ReturnType<ReturnType<typeof mountUI>["daylight"]>,
    weather: WeatherFrame,
    quality: number,
    fov: number,
    burst: number,
    waveClock: number,
  ) {
    const pMain = program(shore, vegetation);
    const bare = pMain !== cache.coast;
    const SUNV = sky?.SUNV ?? manual;
    const { w: W, h: H } = hdrRT;
    device.profiler?.pass("Caustics");
    const caustics = getCaustics();
    const causShift = caustics.render(SUNV, surfRT.t);

    device.profiler?.pass("Water");
    target(hdrRT);
    gl.disable(gl.BLEND);
    gl.useProgram(pMain.p);
    if (!bare && shore > 0 && vegetation > 0) bindT(5, plants());
    bindT(0, surfRT.t);
    bindT(1, caustics.texture);
    bindT(2, pebTex);
    bindT(3, ripples.texture);
    bindT(4, ripples.field);
    const u = pMain.u;
    if (mode === "lagoon")
      for (const input of optics)
        gl.uniform1f(u["u" + input.id], input.valueAsNumber / 100);
    gl.uniform1i(u.uField, 4);
    gl.uniform1i(u.uBed, beds.indexOf(seabed));
    gl.uniform1f(u.uEntry, burst);
    gl.uniform1f(u.uNight, sky?.night ?? 0);
    gl.uniform1f(u.uMoon, sky?.moon ? 1 : 0);
    gl.uniform1f(u.uPower, sky?.power ?? 1);
    gl.uniform1f(u.uClouds, clouds);
    gl.uniform1f(u.uBubbles, bubbles);
    gl.uniform1f(u.uParticles, particles);
    gl.uniform1f(u.uRays, rays);
    gl.uniform1i(u.uLayers, quality < 0.65 ? 2 : quality < 0.85 ? 4 : 6);
    gl.uniform1f(u.uGrass, grass);
    if (shore > 0) {
      if (!bare) {
        gl.uniform1i(u.uPlants, vegetation > 0 ? 5 : 2);
        gl.uniform1f(u.uVegetation, vegetation);
      }
      gl.uniform1f(u.uShore, shore);
      gl.uniform1f(u.uWaveHeight, waves);
      gl.uniform1f(u.uWaveClock, waveClock);
    }
    gl.uniform1f(u.uBoulders, boulders);
    gl.uniform1f(u.uLeaves, leaves);
    gl.uniform2f(u.uWind, weather.vx, weather.vz);
    gl.uniform2f(u.uDrift, weather.x, weather.z);
    gl.uniform1f(u.uRain, weather.rain);
    gl.uniform1f(u.uFog, weather.fog);
    gl.uniform1f(u.uFlash, weather.flash);
    gl.uniform1f(u.uDensity, density);
    gl.uniform1f(u.uTint, tint);
    gl.uniform1f(u.uCaustic, caustic);
    gl.uniform1i(u.uSurf, 0);
    gl.uniform1i(u.uCaus, 1);
    gl.uniform1i(u.uPeb, 2);
    gl.uniform1i(u.uRip, 3);
    gl.uniform3fv(u.uCam, B.pos);
    gl.uniform3fv(u.uR, B.r);
    gl.uniform3fv(u.uU, B.u);
    gl.uniform3fv(u.uF, B.f);
    gl.uniform3fv(u.uSun, SUNV);
    gl.uniform1f(u.uTanF, Math.tan(fov / 2));
    gl.uniform1f(u.uAspect, W / H);
    gl.uniform1f(u.uL, L);
    gl.uniform1f(u.uDepth, DEPTH);
    gl.uniform1f(u.uTime, t);
    gl.uniform1f(u.uRipSize, ripples.size);
    gl.uniform2fv(u.uRipCenter, ripples.center);
    gl.uniform2fv(u.uCausShift, causShift);
    fullscreen();
  }
  return Object.assign(render, { ready, resolveShore, supportsRocks });
}
