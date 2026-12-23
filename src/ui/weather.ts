import { calm, fronts, type Weather } from "../simulation/weather";
import { paint } from "./range";
export function bindWeather(form: HTMLFormElement, signal: AbortSignal) {
  const keys = ["rain", "wind", "bearing", "fog"] as const;
  const field = (key: string) =>
    form.querySelector<HTMLInputElement>("#" + key)!;
  const select = form.querySelector<HTMLSelectElement>("#weatherPreset")!;
  const lightning = field("lightning");
  function read() {
    const values = { ...calm, lightning: lightning.checked };
    for (const key of keys) values[key] = field(key).valueAsNumber;
    return values;
  }
  function refresh() {
    for (const key of keys) paint(field(key), key === "bearing" ? "°" : "%");
  }
  function apply(value: Weather = calm) {
    for (const key of keys) field(key).valueAsNumber = value[key];
    lightning.checked = value.lightning;
    refresh();
    select.value = "custom";
  }
  function preset(key: string) {
    if (!Object.hasOwn(fronts, key)) return;
    const front = fronts[key as keyof typeof fronts];
    apply(front);
    select.value = key;
    field("clouds").valueAsNumber = front.clouds;
  }
  form.addEventListener(
    "input",
    (e) => {
      const control = e.target;
      if (control === select) preset(select.value);
      else if (
        control instanceof HTMLInputElement &&
        (control.closest("#weather") || control.id === "clouds")
      ) {
        refresh();
        select.value = "custom";
      }
    },
    { signal },
  );
  apply();
  return { apply, read, preset };
}
