import { diagnostics } from "../ui/diagnostics";
import { fpsLimit } from "../performance/pacing";
import { loadingScreen } from "../ui/loading";
import { bindCinema } from "../ui/cinema";
import { bindSound } from "../ui/sound";
import {
  readOptions,
  bindInput,
  advanceCamera,
  cameraBasis,
  RenderLoop,
  mountUI,
} from "../index";
import { lifecycle } from "./lifecycle";
import { loadBed } from "../webgl/textureLoader";
import { createEngine } from "./engine";
import type { Output, Frame } from "./contracts";
import { startWorker } from "./workerClient";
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
  const fps = document.getElementById("fps") as HTMLSelectElement;
  let limit = fpsLimit(query.get("fps"));
  fps.value = String(limit);
  fps.addEventListener(
    "change",
    () => {
      limit = fpsLimit(fps.value);
      if (limit) query.set("fps", String(limit));
      else query.delete("fps");
      saveDisplay();
    },
    { signal },
  );
  let recoveryFailed = false;
  function resetGraphics() {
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
  }

  canvas.addEventListener(
    "webglcontextlost",
    (e) => {
      e.preventDefault();
      resetGraphics();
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
      const mode = (document.getElementById("shader") as HTMLSelectElement)
        .value;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const config = {
        mode,
        dpr,
        query: query.toString(),
        width: innerWidth,
        height: innerHeight,
        shore: ui.state.shore,
        vegetation: ui.state.vegetation,
      };
      let monitor: ReturnType<typeof diagnostics> | undefined;
      const output: Output = {
        status(message, rocks) {
          document.getElementById("activeShader")!.textContent = message;
          (document.getElementById("boulders") as HTMLInputElement).disabled =
            !rocks;
        },
        optics: ui.optics,
        stats(ms, w, h, q, details, resources) {
          const thread = remote ? "Worker" : "Main";
          const cap = limit && !fixed ? limit + " FPS" : "uncapped";
          monitor?.stats(details ?? "", resources);
          ui.stats(ms, w, h, q, `WebGL2 · ${thread} · ${cap}\n${details}`);
        },
        sound: sound.frame,
      };
      let ready = false,
        rendered = 0;
      function begin() {
        loading?.stage("Rendering first frame…");
        ready = true;
        loop.schedule();
      }
      const remote =
        !fixed && mode === "full" && !query.has("main")
          ? startWorker(
              canvas,
              config,
              bed,
              output,
              signal,
              begin,
              (screen) => {
                monitor?.present(screen);
                ui.capture(screen);
                loading?.finish();
              },
              () => {
                resetGraphics();
                restart();
                document.getElementById("notice")!.textContent =
                  "Worker unavailable · switched to Safe";
              },
            )
          : undefined;
      if (!fixed && query.has("debug"))
        monitor = diagnostics(signal, remote ? "Worker" : "Main", () => limit);
      const engine = remote
        ? undefined
        : createEngine(canvas, config, output, { own, dispose, signal });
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
      if (fixed) window.__frames = 0;
      const loop = new RenderLoop(
        window,
        () =>
          ready &&
          !signal.aborted &&
          !document.hidden &&
          !engine?.gl.isContextLost() &&
          (!fixed || rendered < options.frames),
        frame,
        () => {
          if (remote) return remote.available();
          if (fixed) return true;
          if (!engine!.available()) return false;
          if (rendered === 1) loading?.finish();
          return true;
        },
        () => (fixed ? 0 : limit),
      );
      own({ dispose: () => loop.pause() });
      function pause() {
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
        const t = options.time ?? elapsed;
        if (!input.dragging) advanceCamera(cam);
        const basis = cameraBasis(cam, t, fixed);
        basis.pos[0] += offset.x;
        basis.pos[2] += offset.z;
        const packet: Frame = {
          state,
          sky,
          fov,
          burst,
          basis,
          t,
          dt,
          seconds: loop.frameSeconds,
          workSeconds: loop.pacer.workSeconds,
          tap,
          anchor,
          width: innerWidth,
          height: innerHeight,
        };
        if (remote) remote.draw(packet);
        else {
          if (!engine!.draw(packet)) return;
          monitor?.present(canvas);
          ui.capture(canvas);
        }
        if (anchor && tap) anchor = tap;
        tap = undefined;
        if (fixed) window.__frames = ++rendered;
        else rendered++;
      }
      loading?.stage("Loading seabed textures…");
      if (engine)
        loadBed(engine.gl, engine.texture, bed, signal, begin, ui.fail);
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
