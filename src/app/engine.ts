import { geometryPass } from "../geometry/pass";
import { shoalVisible } from "../geometry/frustum";
import { stoneGrowth } from "../simulation/shoal";
import { FrameHistory } from "../performance/pacing";
import { Startup, frameGate, initialScale } from "../performance/startup";
import { beds } from "../simulation/seabeds";
import { shiftWindow } from "../simulation/rippleWindow";
import { WeatherMotion } from "../simulation/weather";
import { qualityPlan } from "../performance/quality";
import { createDevice } from "../webgl/context";
import { createOcean } from "../simulation/ocean";
import { createRipples } from "../simulation/ripples";
import { projectDrop } from "../simulation/projectDrop";
import { createCaustics } from "../lighting/caustics";
import { createPost, glareInterval } from "../postprocessing/pipeline";
import { AdaptiveQuality } from "../loop";
import { readOptions } from "../options";
import { lifecycle } from "./lifecycle";
import { resizeTarget } from "./resize";
import { resourceScope } from "../webgl/resources";
import { fullscreenTriangle } from "../webgl/fullscreen";
import { createWaterPass, DEPTH } from "./renderer";
import type { Frame, Settings, Output } from "./contracts";
// Same simulation and passes for the foreground and worker. No DOM reads.
export function createEngine(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  config: Settings,
  output: Output,
  resources: ReturnType<typeof lifecycle>,
) {
  const { own } = resources;
  const { mode, dpr, shore, vegetation } = config;
  let { width: innerWidth, height: innerHeight } = config;
  const query = new URLSearchParams(config.query),
    options = readOptions(query),
    fixed = options.time !== null;
  const device = createDevice(canvas, fixed, query.has("debug")),
    { gl } = device;
  const { profiler } = device;
  if (profiler) own(profiler);
  const scope = own(resourceScope(device));
  const fullscreen = fullscreenTriangle(gl, scope);
  const ocean = own(createOcean(device, fullscreen));
  const ripples = own(createRipples(device, fullscreen, mode === "full"));
  const plan = qualityPlan(query, fixed, dpr);
  let startup = plan.adaptive ? new Startup() : null;
  const gate = own(frameGate(gl));
  const eco = query.get("caustics") === "eco";
  let caustics = createCaustics(
    device,
    ocean.L,
    DEPTH,
    eco ||
      (query.get("caustics") !== "rgb" &&
        (!!startup || query.get("quality") === "low")),
  );
  own({ dispose: () => caustics.dispose() });
  const texture = scope.tex(1024, 1024, gl.SRGB8_ALPHA8, {
    wrap: gl.REPEAT,
    mip: true,
    aniso: 16,
  });
  const hybrid = mode === "full" && query.has("hybrid");
  let geometry: ReturnType<typeof geometryPass> | undefined,
    failed = false;
  const water = createWaterPass(
    device,
    scope,
    fullscreen,
    ocean,
    ripples,
    () => caustics,
    texture,
    shore,
    vegetation,
    mode,
    output,
    hybrid,
  );
  let pipeline = createPost(
    device,
    fullscreen,
    !startup && plan.glare,
    query.get("view"),
  );
  own({ dispose: () => pipeline.dispose() });
  let quality = startup
    ? initialScale(innerWidth, innerHeight, dpr)
    : plan.scale;
  let hdr = resizeTarget(
    canvas,
    undefined,
    innerWidth,
    innerHeight,
    dpr * quality,
    pipeline.resize,
  );
  function resize(force = false) {
    hdr = resizeTarget(
      canvas,
      force ? undefined : hdr,
      innerWidth,
      innerHeight,
      dpr * quality,
      pipeline.resize,
    );
  }

  const adaptive = new AdaptiveQuality();
  const wind = new WeatherMotion();
  let waveTime = 0;
  let rendered = 0;
  const history = profiler ? new FrameHistory() : undefined;
  let sampleStart = 0,
    intervals = 0;
  function draw(frame: Frame) {
    const { state, sky, fov, burst, basis, t, dt, seconds, tap, anchor } =
      frame;
    innerWidth = frame.width;
    innerHeight = frame.height;
    if (seconds === 0) intervals = 0;
    if (!water.ready(state.shore, state.vegetation)) return false;
    // Resize only after the preceding frame has retired. Don't issue
    // synchronous framebuffer checks behind a slow first draw.
    if (startup) {
      const next = startup.sample(frame.workSeconds, quality, plan.scale);
      if (next !== quality) {
        if (next === plan.scale) {
          startup = null;
          if (!eco && query.get("caustics") !== "rgb") {
            const full = createCaustics(device, ocean.L, DEPTH);
            caustics.dispose();
            caustics = full;
          }
          if (plan.glare) {
            const post = createPost(
              device,
              fullscreen,
              true,
              query.get("view"),
            );
            pipeline.dispose();
            pipeline = post;
          }
        }
        quality = next;
        resize(!startup && plan.glare);
      }
    } else if (plan.adaptive) {
      quality = adaptive.sample(frame.workSeconds, quality);
    }
    resize();
    profiler?.begin();
    profiler?.pass("Ocean FFT");
    try {
      const weather = wind.sample(
        state.weather,
        t,
        fixed ? (rendered === 0 ? t : 0) : dt,
      );
      waveTime += dt * state.speed;
      ocean.runFFT(
        (options.time ?? waveTime) * 0.9,
        Math.min(1.8, state.waves * (1 + weather.gust * 0.5)),
        weather,
      );
      // Project into the destination window, not the previous camera frame.
      const dropCenter = [...ripples.center];
      if (tap) shiftWindow(dropCenter, basis);
      const project = (point: number[]) =>
        projectDrop(
          (point[0] / innerWidth) * 2 - 1,
          1 - (point[1] / innerHeight) * 2,
          basis,
          fov,
          hdr.w / hdr.h,
          dropCenter,
          ripples.size,
        );
      const drop = tap ? project(tap) : null;
      const from = anchor && tap ? project(anchor) : null;
      if (anchor && tap) {
        if (drop) drop[3] *= 0.24;
      }
      if (drop) drop[3] *= state.strength;
      output.sound({
        immersion: Math.max(0, Math.min(1, -basis.pos[1] * 6)),
        gust: weather.gust,
        rain: weather.rain,
        flash: weather.flash,
        waves: state.waves,
        speed: state.speed,
        drop: drop ? drop[3] / 0.07 : 0,
      });
      const shore = water.resolveShore(state.shore, state.vegetation);
      // One growth curve for both passes, not a pow per stone per ray.
      const boulders = water.supportsRocks() ? stoneGrowth(state.boulders) : 0;
      ripples.step(basis, drop, weather.rain, from, {
        bed: beds.indexOf(state.seabed),
        shore,
        boulders,
        surface: ocean.surfRT.t,
        length: ocean.L,
      });
      let mesh;
      const meshWidth = Math.max(1, Math.ceil(hdr.w * 0.5));
      const meshHeight = Math.max(1, Math.ceil(hdr.h * 0.5));
      if (
        hybrid &&
        !failed &&
        boulders > 0 &&
        shoalVisible(basis, meshWidth / meshHeight, fov, state.boulders)
      ) {
        profiler?.pass("Geometry");
        try {
          geometry ??= own(geometryPass(device, "auto"));
          // The screen-space candidate is a hint, not a final depth source;
          // half resolution reduces opt-in cost and rejected edges fall back.
          const target = geometry.render(
            meshWidth,
            meshHeight,
            basis,
            fov,
            state.boulders,
          );
          // Frustum culling found no rocks: keep the analytic path and avoid
          // sampling an empty depth target for every water fragment.
          if (geometry.draws > 0) mesh = target;
        } catch (error) {
          if (gl.isContextLost()) throw error;
          failed = true;
          geometry?.dispose();
          console.warn("Geometry disabled", error);
        }
      }
      water(
        hdr,
        basis,
        t,
        { ...state, shore, boulders },
        sky,
        weather,
        quality,
        fov,
        burst,
        options.time ?? waveTime,
        mesh,
        query.get("hybrid") === "mask",
      );
      pipeline.post(
        t,
        state.exposure,
        caustics.texture,
        glareInterval(fixed, quality, dpr),
        state.bloom,
      );
    } finally {
      profiler?.finish();
    }
    if (profiler) {
      history!.add(seconds);
      const now = performance.now();
      if (!intervals) sampleStart = now;
      if (++intervals >= 16 || now - sampleStart >= 500 || fixed) {
        output.stats(
          !fixed && intervals > 1 ? (now - sampleStart) / (intervals - 1) : 0,
          hdr.w,
          hdr.h,
          quality,
          history!.report() + profiler.report(),
          device.tracker!.snapshot(),
        );
        intervals = 1;
        sampleStart = now;
      }
    }
    rendered++;
    if (!fixed) gate.submit();
    return true;
  }
  return { gl, texture, draw, available: gate.available };
}
