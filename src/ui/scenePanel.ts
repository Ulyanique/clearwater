import { sceneState } from "../scene";
export function bindPanel(signal: AbortSignal, hideHint: () => void) {
  const panel = document.querySelector<HTMLDetailsElement>("#scene")!;
  const form = panel.querySelector("form")!;
  const fields = ["density", "elevation", "azimuth", "exposure"] as const;
  const settings = { density: 0, elevation: 0, azimuth: 0, exposure: 0 };
  function read(reset = false) {
    for (const key of fields) {
      const slider = form.elements.namedItem(key) as HTMLInputElement;
      if (reset) slider.value = slider.defaultValue;
      settings[key] = slider.valueAsNumber;
      const unit = key === "azimuth" || key === "elevation" ? "°" : "%";
      const text = slider.value + unit;
      slider.setAttribute("aria-valuetext", text);
      (slider.previousElementSibling as HTMLOutputElement).value = text;
    }
    return sceneState(settings);
  }
  let state = read();
  form.addEventListener(
    "input",
    () => {
      state = read();
    },
    { signal },
  );
  form.addEventListener(
    "reset",
    (e) => {
      e.preventDefault();
      state = read(true);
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
    },
    { signal },
  );
  return {
    panel,
    get state() {
      return state;
    },
  };
}
