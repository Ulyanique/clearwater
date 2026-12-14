import { paint } from "./range";
const defaults = { leaves: 0, bubbles: 0, particles: 100, rays: 0 };
type Effects = typeof defaults;
const keys = Object.keys(defaults) as (keyof Effects)[];
function valid(key: keyof Effects, n: number) {
  return (
    Number.isInteger(n) && n >= 0 && n <= (key === "particles" ? 200 : 100)
  );
}
export function waterEffects(form: HTMLFormElement) {
  const field = (key: keyof Effects) =>
    form.querySelector<HTMLInputElement>("#" + key)!;
  function read(divisor = 1) {
    const result = { ...defaults };
    for (const key of keys) {
      const slider = field(key);
      paint(slider);
      result[key] = slider.valueAsNumber / divisor;
    }
    return result;
  }
  function apply(values: Partial<Effects> = {}) {
    const next = { ...defaults };
    for (const key of keys) {
      const n = values[key];
      if (n === undefined) continue;
      if (!valid(key, n)) throw Error("Invalid water effect");
      next[key] = n;
    }
    for (const key of keys) field(key).valueAsNumber = next[key];
  }
  function configure(query: URLSearchParams) {
    let changed = false;
    for (const key of keys) {
      const n = Number(query.get(key) || NaN);
      if (valid(key, n)) {
        field(key).valueAsNumber = n;
        changed = true;
      }
    }
    if (changed) form.dispatchEvent(new Event("input"));
  }
  return { read, apply, configure };
}
