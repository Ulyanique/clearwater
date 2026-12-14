import { bindWeather } from "./weather";
import { validateWeather, type Weather } from "../simulation/weather";
import { paint } from "./range";
import { bindSky, validateSky, type SkySettings } from "./sky";
import { sceneState } from "../scene";
const fields = [
  "density",
  "elevation",
  "azimuth",
  "exposure",
  "tint",
  "waves",
  "speed",
  "strength",
  "caustic",
  "bloom",
] as const;
type Values = Record<(typeof fields)[number], number>;
const presets: Record<string, Partial<Values>> = {
  lagoon: {
    density: 72,
    tint: 75,
    waves: 45,
    speed: 65,
    elevation: 62,
    exposure: 108,
    caustic: 115,
  },
  dawn: {
    density: 125,
    tint: 8,
    waves: 62,
    speed: 70,
    elevation: 10,
    azimuth: 16,
    exposure: 86,
    bloom: 155,
  },
  swell: {
    density: 158,
    tint: 36,
    waves: 145,
    speed: 140,
    strength: 145,
    azimuth: -36,
    elevation: 25,
    exposure: 91,
    caustic: 80,
  },
};
const storageKey = "clearwater.scene.v1";
export function bindPanel(
  signal: AbortSignal,
  hideHint: () => void,
  fixed: boolean,
) {
  const panel = document.querySelector<HTMLDetailsElement>("#scene")!;
  const form = panel.querySelector("form")!;
  const weather = bindWeather(form, signal);
  const sky = bindSky(form, signal);
  const draw = form.querySelector<HTMLInputElement>("#drawRipples")!;
  const leaves = form.querySelector<HTMLInputElement>("#leaves")!;
  const settings = {} as Values;
  const snapshot = () => ({
    ...settings,
    draw: draw.checked,
    leaves: leaves.valueAsNumber,
    sky: sky.settings(),
    weather: weather.read(),
  });
  const input = (key: keyof Values) =>
    form.elements.namedItem(key) as HTMLInputElement;
  function read() {
    paint(leaves);
    for (const key of fields) {
      const slider = input(key);
      settings[key] = slider.valueAsNumber;
      paint(slider, key === "azimuth" || key === "elevation" ? "°" : "%");
    }
    return {
      ...sceneState(settings),
      draw: draw.checked,
      leaves: leaves.valueAsNumber / 100,
      weather: weather.read(),
      clouds: sky.settings().clouds / 100,
      tint: settings.tint / 100,
      waves: settings.waves / 100,
      speed: settings.speed / 100,
      strength: settings.strength / 100,
      caustic: settings.caustic / 100,
      bloom: settings.bloom / 100,
    };
  }
  let state = read();
  function update() {
    state = read();
    if (!fixed) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(snapshot()));
      } catch {
        /* Storage may be disabled. */
      }
    }
  }
  function apply(
    values: Partial<Values>,
    atmosphere?: SkySettings,
    conditions?: Weather,
    drawing = false,
    density = 0,
  ) {
    draw.checked = drawing;
    leaves.valueAsNumber = density;
    weather.apply(conditions);
    sky.apply(atmosphere);
    for (const key of fields)
      input(key).value = String(values[key] ?? input(key).defaultValue);
    update();
  }
  function restore(text: string) {
    const data = JSON.parse(text);
    for (const key of fields) {
      const value = data[key],
        slider = input(key);
      if (
        !Number.isInteger(value) ||
        value < Number(slider.min) ||
        value > Number(slider.max)
      )
        throw Error("Invalid scene");
    }
    const { draw = false, leaves = 0 } = data;
    if (
      typeof draw !== "boolean" ||
      !Number.isInteger(leaves) ||
      leaves < 0 ||
      leaves > 100
    )
      throw Error("Invalid water effects");
    apply(
      data,
      validateSky(data.sky),
      validateWeather(data.weather),
      draw,
      leaves,
    );
  }
  if (!fixed) {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) restore(saved);
    } catch {
      /* Ignore malformed or inaccessible storage. */
    }
  }
  form.addEventListener("input", update, { signal });
  form.addEventListener(
    "reset",
    (e) => {
      e.preventDefault();
      apply({});
    },
    { signal },
  );
  for (const button of form.querySelectorAll<HTMLButtonElement>(
    "[data-preset]",
  ))
    button.addEventListener(
      "click",
      () => apply(presets[button.dataset.preset!]),
      { signal },
    );
  const tabs = form.querySelectorAll<HTMLButtonElement>("[aria-controls]");
  for (const button of tabs)
    button.addEventListener(
      "click",
      () => {
        for (const tab of tabs) {
          tab.setAttribute("aria-pressed", String(tab === button));
          document.getElementById(tab.getAttribute("aria-controls")!)!.hidden =
            tab !== button;
        }
      },
      { signal },
    );
  panel.addEventListener(
    "toggle",
    () => {
      if (panel.open) hideHint();
    },
    { signal },
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && panel.open) {
        panel.open = false;
        panel.querySelector("summary")!.focus();
      }
      if (e.key === "h" && !e.ctrlKey && !e.altKey && !e.metaKey && !e.repeat)
        document.body.classList.toggle("clean");
    },
    { signal },
  );
  return {
    panel,
    sky,
    weather,
    restore,
    serialize: () => JSON.stringify(snapshot(), null, 2),
    get state() {
      return state;
    },
  };
}
