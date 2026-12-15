import { paint } from "./range";
const defaults = {
  shore: 0,
  vegetation: 72,
  boulders: 0,
  grass: 0,
  leaves: 0,
  bubbles: 0,
  particles: 100,
  rays: 0,
};
type Effects = typeof defaults;
const keys = Object.keys(defaults) as (keyof Effects)[];
function valid(key: keyof Effects, n: number) {
  return (
    Number.isInteger(n) && n >= 0 && n <= (key === "particles" ? 200 : 100)
  );
}
export function waterEffects(form: HTMLFormElement) {
  const bed = form.querySelector<HTMLSelectElement>("#seabed")!;
  const field = (key: keyof Effects) =>
    form.querySelector<HTMLInputElement>("#" + key)!;
  function read(divisor = 1) {
    const result = { ...defaults };
    for (const key of keys) {
      const slider = field(key);
      paint(slider);
      result[key] = slider.valueAsNumber / divisor;
    }
    return { ...result, seabed: bed.value };
  }
  function apply(values: Partial<Effects> & { seabed?: string } = {}) {
    const { seabed = "mixed" } = values;
    if (!beds.includes(seabed)) throw Error("Invalid seabed");
    const next = { ...defaults };
    for (const key of keys) {
      const n = values[key];
      if (n === undefined) continue;
      if (!valid(key, n)) throw Error("Invalid water effect");
      next[key] = n;
    }
    bed.value = seabed;
    for (const key of keys) field(key).valueAsNumber = next[key];
  }
  function configure(query: URLSearchParams) {
    const selected = query.get("bed") ?? "";
    let changed = beds.includes(selected);
    if (changed) bed.value = selected;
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

export const beds = ["mixed", "sand", "river", "rock"];
