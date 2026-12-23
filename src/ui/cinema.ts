import { bindTravel } from "./travel";
import type { moveCamera } from "../camera";
import type { mountUI } from "./index";
import { daylight } from "../lighting/daylight";
import { paint, label } from "./range";
import { fronts } from "../simulation/weather";
import type { Vec3 } from "../vector";

type State = ReturnType<typeof mountUI>["state"];
type Camera = Parameters<typeof moveCamera>[0];
const shots = {
  dive: [-0.62, -0.18],
  snell: [-0.65, 1.55],
  surface: [0.38, -0.15],
  overhead: [3.3, -1.42],
  horizon: [1.45, -0.04],
  classic: [1.55, -0.72],
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
function blend(a: State, b: State, k: number) {
  const state = { ...b, weather: { ...b.weather } };
  for (const key of [
    "density",
    "exposure",
    "tint",
    "waves",
    "speed",
    "strength",
    "caustic",
    "bloom",
    "clouds",
    "leaves",
    "shore",
    "vegetation",
    "boulders",
    "grass",
    "particles",
    "rays",
    "bubbles",
  ] as const)
    state[key] = mix(a[key], b[key], k);
  for (const key of ["rain", "wind", "fog", "bearing"] as const)
    state.weather[key] = mix(a.weather[key], b.weather[key], k);
  const sun = a.SUNV.map((v, i) => mix(v, b.SUNV[i], k));
  const length = Math.hypot(...sun);
  state.SUNV = sun.map((v) => v / length) as Vec3;
  return state;
}
export function bindCinema(
  panel: HTMLDetailsElement,
  cam: Camera,
  signal: AbortSignal,
  query = new URLSearchParams(),
) {
  const travel = bindTravel(signal);
  panel.addEventListener(
    "readpose",
    (event) =>
      Object.assign((event as CustomEvent).detail, travel.position, {
        yaw: cam.yaw,
        pitch: cam.pitch,
      }),
    { signal },
  );
  panel.addEventListener(
    "writepose",
    (event) => {
      const { x, z, yaw, pitch } = (event as CustomEvent).detail;
      travel.setPosition(x, z);
      cam.yaw = yaw;
      cam.pitch = pitch;
    },
    { signal },
  );
  const field = (id: string) =>
    panel.querySelector<HTMLInputElement>("#" + id)!;
  const fov = field("fov"),
    idle = field("idle"),
    mode = panel.querySelector<HTMLSelectElement>("#motion")!;
  let target: number[] | undefined,
    clock = 0,
    elapsed = 0,
    previous: State | undefined,
    from: State | undefined;
  let previousLight = { night: 0, power: 1, moon: false },
    startLight = previousLight;
  function transition() {
    startLight = previousLight;
    from = previous;
    elapsed = 0;
  }
  function manual() {
    mode.value = "manual";
    target = undefined;
    cam.vp = cam.vy = 0;
  }
  function change() {
    transition();
    target = undefined;
    cam.vp = cam.vy = 0;
    clock = 0;
  }
  mode.addEventListener("change", change, { signal });
  for (const button of panel.querySelectorAll<HTMLButtonElement>("[data-shot]"))
    button.addEventListener(
      "click",
      () => {
        manual();
        transition();
        target = shots[button.dataset.shot as keyof typeof shots];
        if (target === shots.snell) {
          fov.value = "112";
          refresh();
        } else if (target === shots.classic) {
          fov.value = "64";
          refresh();
        }
      },
      { signal },
    );
  for (const button of panel.querySelectorAll("[data-preset]"))
    button.addEventListener("click", transition, { signal });
  field("weatherPreset").addEventListener("input", transition, { signal });
  panel.addEventListener("looksky", manual, { signal });
  const altitude = field("altitude");
  const height = Number(query.get("height") || NaN);
  if (height >= -1.5 && height <= 4) cam.h = height;
  function syncHeight() {
    altitude.valueAsNumber = Math.round(cam.h * 100);
    label(altitude, (altitude.valueAsNumber / 100).toFixed(2) + " m");
  }
  syncHeight();
  altitude.addEventListener(
    "input",
    () => {
      manual();
      cam.h = altitude.valueAsNumber / 100;
      syncHeight();
    },
    { signal },
  );
  let submerged = cam.h < 0,
    burst = 0;
  const angle = Number(query.get("fov") || NaN);
  if (angle >= 35 && angle <= 115) fov.valueAsNumber = angle;
  const refresh = () => paint(fov, "°");
  refresh();
  fov.addEventListener("input", refresh, { signal });
  let timer: number;
  function wake() {
    document.body.classList.remove("idle");
    window.clearTimeout(timer);
    if (idle.checked && !panel.open)
      timer = window.setTimeout(
        () => document.body.classList.add("idle"),
        4000,
      );
  }
  for (const event of [
    "pointermove",
    "pointerdown",
    "keydown",
    "focusin",
  ] as const)
    window.addEventListener(event, wake, { signal });
  idle.addEventListener("change", wake, { signal });
  panel.addEventListener("toggle", wake, { signal });
  signal.addEventListener("abort", () => {
    window.clearTimeout(timer);
    document.body.classList.remove("idle");
  });
  panel.addEventListener(
    "reset",
    () => {
      manual();
      transition();
      target = shots.classic;
      cam.yaw = 0;
      travel.reset();
      fov.value = "64";
      refresh();
      idle.checked = false;
      wake();
    },
    { signal },
  );
  function frame(
    dt: number,
    state: State,
    dragging: boolean,
    sampleSky: (dt: number) => ReturnType<typeof daylight> | null,
    drawing = dragging && state.draw,
  ) {
    if (!dragging) clock += dt;
    if (travel.vertical) {
      manual();
      cam.h = Math.min(
        4,
        Math.max(-1.5, cam.h + travel.vertical * Math.min(dt, 0.2)),
      );
    }
    const ambient = mode.value === "ambient";
    if (ambient) {
      const phase = (clock * Math.PI) / 60;
      const storm = 0.5 - 0.5 * Math.cos(phase * 2);
      state = blend(
        { ...state, weather: fronts.clear, clouds: 0 },
        { ...state, weather: fronts.rain, clouds: 0.87 },
        storm,
      );
      target = [1.7 + 1.25 * Math.sin(phase), -0.71 + 0.65 * Math.cos(phase)];
    }
    if (!dragging) {
      if (mode.value !== "manual")
        cam.yaw += dt * (mode.value === "glide" ? 0.11 : 0.055);
      if (target) {
        const k = 1 - Math.exp(-dt * 2.6);
        cam.h = mix(cam.h, target[0], k);
        cam.pitch = mix(cam.pitch, target[1], k);
      }
    }
    if (altitude.valueAsNumber !== Math.round(cam.h * 100)) syncHeight();
    burst = Math.max(0, burst - dt / 1.35);
    if (!submerged && cam.h < 0) burst = 1;
    submerged = cam.h < 0;
    let sky = ambient ? daylight((420 + clock * 12) % 1440) : sampleSky(dt);
    if (sky) state = { ...state, SUNV: sky.SUNV };
    elapsed += dt;
    if (from && elapsed < 2) {
      const t = elapsed / 2;
      const k = t * t * (3 - 2 * t);
      state = blend(from, state, k);
      sky = {
        SUNV: state.SUNV,
        night: mix(startLight.night, sky?.night ?? 0, k),
        power: mix(startLight.power, sky?.power ?? 1, k),
        moon: k < 0.5 ? startLight.moon : (sky?.moon ?? false),
      };
    } else from = undefined;
    previousLight = sky ?? { night: 0, power: 1, moon: false };
    previous = state;
    return {
      state,
      sky,
      burst,
      offset: travel.step(
        drawing ? 0 : dt,
        cam.yaw,
        ambient ? 0.14 : mode.value === "glide" ? 0.42 : 0,
      ),
      fov: (fov.valueAsNumber * Math.PI) / 180,
    };
  }
  return {
    frame,
    interrupt() {
      if (target || mode.value !== "manual") {
        manual();
        transition();
      }
    },
  };
}
