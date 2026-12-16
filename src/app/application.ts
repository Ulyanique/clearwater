import { loadingScreen } from "../ui/loading";
import { Startup, frameGate, initialScale } from "../performance/startup";
import { beds } from "../ui/waterEffects";
import { shiftWindow } from "../simulation/rippleWindow";
import { bindCinema } from "../ui/cinema";
import { bindSound } from "../ui/sound";
import { WeatherMotion } from "../simulation/weather";
import { qualityPlan } from "../performance/quality";
import {
  createDevice,
  createOcean,
  createPost,
  createRipples,
  createCaustics,
  readOptions,
  bindInput,
  advanceCamera,
  cameraBasis,
  projectDrop,
  RenderLoop,
  AdaptiveQuality,
  glareInterval,
  mountUI,
} from "../index";
import { lifecycle } from "./lifecycle";
import { resizeTarget } from "./resize";
import { resourceScope } from "../webgl/resources";
import { fullscreenTriangle } from "../webgl/fullscreen";
import { loadBed } from "../webgl/textureLoader";
import { createWaterPass, DEPTH } from "./renderer";
declare global {
  interface Window {
    __frames?: number;
  }
}
export function start(
  canvas: HTMLCanvasElement,
  bed: string,
  query: URLSearchParams,
) {
  const options = readOptions(query),
    fixed = options.time !== null;
  const app = lifecycle();
  const { signal } = app;
  const loading = loadingScreen(fixed, signal);
  const ui = app.own(mountUI(fixed, query.has("debug"), query));
  const sound = app.own(bindSound(ui.panel, signal));
  const cam = { yaw: options.yaw, pitch: options.pitch, vy: 0, vp: 0, h: 1.55 };
  const cinema = bindCinema(ui.panel, cam, signal, query);
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (!ui.state.draw && !e.shiftKey) cinema.interrupt();
    },
    { signal },
  );
  ui.panel.addEventListener(
    "looksky",
    () => {
      const direction = ui.daylight(0)!.SUNV;
      cam.yaw = Math.atan2(direction[0], -direction[2]);
      cam.pitch = 0;
      cam.vy = cam.vp = 0;
    },
    { signal },
  );
  let session: ReturnType<typeof initialize> | undefined;
  function stop() {
    session?.dispose();
    session = undefined;
  }
  app.own({ dispose: stop });
  window.addEventListener(
    "pagehide",
    (e) => {
      if (!e.persisted) app.dispose();
    },
    { signal },
  );
  function saveDisplay() {
    try {
      history.replaceState(null, "", `?${query}${location.hash}`);
    } catch {
      /* sandboxed file */
    }
  }
  let recoveryFailed = false;
  canvas.addEventListener(
    "webglcontextlost",
    (e) => {
      e.preventDefault();
      stop();
      sound.dispose();
      ui.hidePanel();
      // Never replay the workload that just lost the context, even on reload.
      if (!fixed) {
        for (const key of ["full", "lagoon"]) query.delete(key);
        query.set("safe", "");
        query.set("quality", "low");
        query.set("caustics", "eco");
        query.set("noglare", "");
        for (const [id, value] of [
          ["shader", "safe"],
          ["quality", "low"],
          ["causMode", "eco"],
        ]) {
          const select = document.getElementById(id) as HTMLSelectElement;
          select.value = value;
          select.dispatchEvent(new Event(id === "shader" ? "change" : "input"));
        }
        saveDisplay();
      }
      ui.fail(
        "Graphics context lost. Waiting for recovery… Reload if this persists.",
      );
    },
    { signal },
  );
  function restart() {
    stop();
    ui.clearError();
    try {
      session = initialize();
    } catch (error) {
      ui.fail(`Graphics recovery failed: ${error}`);
    }
  }
  canvas.addEventListener(
    "webglcontextrestored",
    () => {
      if (recoveryFailed) {
        ui.fail("Automatic recovery stopped. Reload in Safe mode.");
        return;
      }
      restart();
      recoveryFailed = !session;
    },
    { signal },
  );
  ui.panel.addEventListener(
    "displaychange",
    (event) => {
      ui.setDebug(query.has("debug"));
      recoveryFailed = false;
      saveDisplay();
      restart();
      if (!session) event.preventDefault();
    },
    { signal },
  );
  if (loading) loading.begin(restart);
  else
    try {
      session = initialize();
    } catch (error) {
      ui.fail(String(error));
      app.dispose();
      throw error;
    }
  return {
    dispose: app.dispose,
    get state() {
      return ui.state;
    },
    get pending() {
      return session?.pending ?? null;
    },
  };
  // Each context generation owns its own listeners, texture upload and frame loop.
  function initialize() {
    const { signal, own, dispose } = lifecycle();
    try {
      const device = createDevice(canvas, fixed, query.has("debug")),
        { gl } = device;
      const { profiler } = device;
      if (profiler) own(profiler);
      const scope = own(resourceScope(device));
      const fullscreen = fullscreenTriangle(gl, scope);
      const ocean = own(createOcean(device, fullscreen));
      const mode = (document.getElementById("shader") as HTMLSelectElement)
        .value;
      const ripples = own(createRipples(device, fullscreen, mode === "full"));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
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
      const water = createWaterPass(
        device,
        scope,
        fullscreen,
        ocean,
        ripples,
        () => caustics,
        texture,
        ui.state.shore,
        ui.state.vegetation,
        mode,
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

      let anchor: number[] | undefined;
      let tap = query.get("tap")?.split(",").map(Number);
      const input = own(
        bindInput(
          canvas,
          cam,
          (x, y, stroke) => {
            if (stroke !== "move")
              anchor = stroke === "start" ? [x, y] : undefined;
            tap = [x, y];
          },
          ui.hideHint,
          () => ui.state.draw,
        ),
      );
      const adaptive = new AdaptiveQuality();
      let ready = false;
      const wind = new WeatherMotion();
      let waveTime = 0;
      let rendered = 0;
      if (fixed) window.__frames = 0;
      const loop = new RenderLoop(
        window,
        () =>
          ready &&
          !signal.aborted &&
          !document.hidden &&
          !gl.isContextLost() &&
          (!fixed || rendered < options.frames),
        frame,
        () => {
          if (fixed) return true;
          if (!gate.available()) return false;
          if (rendered === 1) loading?.finish();
          return true;
        },
      );
      own({ dispose: () => loop.pause() });
      let sampleStart = 0,
        intervals = 0;
      function pause() {
        intervals = 0;
        loop.pause();
        input.cancel();
      }
      document.addEventListener(
        "visibilitychange",
        () => {
          if (document.hidden) pause();
          else loop.schedule();
        },
        { signal },
      );
      function frame(elapsed: number, dt: number) {
        const { state, sky, fov, offset, burst } = cinema.frame(
          loop.frameSeconds,
          ui.state,
          input.dragging,
          ui.daylight,
          input.drawing,
        );
        if (!water.ready(state.shore, state.vegetation)) return;
        // Resize only after the preceding frame has retired. Don't issue
        // synchronous framebuffer checks behind a slow first draw.
        if (startup) {
          const next = startup.sample(loop.frameSeconds, quality, plan.scale);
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
          quality = adaptive.sample(loop.frameSeconds, quality);
        }
        resize();
        const t = options.time ?? elapsed;
        if (!input.dragging) advanceCamera(cam);
        const basis = cameraBasis(cam, t, fixed);
        basis.pos[0] += offset.x;
        basis.pos[2] += offset.z;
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
            anchor = tap;
            if (drop) drop[3] *= 0.24;
          }
          if (drop) drop[3] *= state.strength;
          sound.frame({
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
          const boulders = water.supportsRocks()
            ? 1 - (1 - state.boulders) ** 2.4
            : 0;
          ripples.step(basis, drop, weather.rain, from, {
            bed: beds.indexOf(state.seabed),
            shore,
            boulders,
            surface: ocean.surfRT.t,
            length: ocean.L,
          });
          tap = undefined;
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
        ui.capture(canvas);
        if (profiler) {
          const now = performance.now();
          if (!intervals) sampleStart = now;
          if (++intervals >= 16 || now - sampleStart >= 500 || fixed) {
            ui.stats(
              !fixed && intervals > 1
                ? (now - sampleStart) / (intervals - 1)
                : 0,
              hdr.w,
              hdr.h,
              quality,
              profiler.report(),
            );
            intervals = 1;
            sampleStart = now;
          }
        }
        if (fixed) {
          window.__frames = ++rendered;
          return;
        }
        rendered++;
        gate.submit();
      }
      loading?.stage("Loading seabed textures…");
      loadBed(
        gl,
        texture,
        bed,
        signal,
        () => {
          loading?.stage("Rendering first frame…");
          ready = true;
          loop.schedule();
        },
        ui.fail,
      );
      ui.showPanel();
      return {
        dispose,
        get pending() {
          return loop.pending;
        },
      };
    } catch (error) {
      dispose();
      throw error;
    }
  }
}
