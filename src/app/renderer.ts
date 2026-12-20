import type { Output, Frame, WaterState } from "./contracts";
import { plantAtlas } from "../webgl/plantAtlas";
import { beds } from "../simulation/seabeds";
import type { WeatherFrame } from "../simulation/weather";
import type {
  cameraBasis,
  createDevice,
  createCaustics,
  createRipples,
  createOcean,
} from "../index";
import type { resourceScope } from "../webgl/resources";
import { waterPrograms } from "./waterPrograms";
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
  output: Pick<Output, "status" | "optics">,
  hybrid = false,
) {
  const { gl, bindT, target } = device;
  const { surfRT, L } = ocean;
  const programs = waterPrograms(
    gl,
    scope,
    mode,
    initialShore,
    initialVegetation,
    output.status,
    hybrid,
  );
  const { ready, resolveShore, supportsRocks, program } = programs;
  const plants = plantAtlas(gl, scope);
  const { optics } = output;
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
    }: WaterState,
    sky: Frame["sky"],
    weather: WeatherFrame,
    quality: number,
    fov: number,
    burst: number,
    waveClock: number,
    mesh?: { color: { t: WebGLTexture }; normalDistance: WebGLTexture },
    mask = false,
  ) {
    const pMain = program(shore, vegetation);
    const bare = !programs.hasPlants(pMain);
    const SUNV = sky?.SUNV ?? manual;
    const { w: W, h: H } = hdrRT;
    device.profiler?.pass("Caustics");
    const caustics = getCaustics();
    const causShift = caustics.render(SUNV, surfRT.t, ocean.revision);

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
    if (hybrid && supportsRocks()) {
      bindT(6, mesh?.color.t ?? pebTex);
      bindT(7, mesh?.normalDistance ?? pebTex);
      gl.uniform1i(u.uRockBase, 6);
      gl.uniform1i(u.uRockDepth, 7);
      gl.uniform1i(u.uMeshReady, Number(!!mesh));
      gl.uniform1i(u.uMeshMask, Number(mask));
    }
    if (programs.isLagoon())
      for (const input of optics) gl.uniform1f(u[input.name], input.value);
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
