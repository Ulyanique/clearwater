import { label } from "./range";
import { clockLabel, DAY, daylight } from "../lighting/daylight";
export interface SkySettings {
  clock: boolean;
  auto: boolean;
  minutes: number;
  duration: number;
  clouds: number;
}
const defaults: SkySettings = {
  clock: false,
  auto: false,
  minutes: 720,
  duration: 120,
  clouds: 0,
};
export function validateSky(value: SkySettings = defaults) {
  const within = (v: number, min: number, max: number) =>
    Number.isInteger(v) && v >= min && v <= max;
  if (
    typeof value.clock !== "boolean" ||
    typeof value.auto !== "boolean" ||
    !within(value.minutes, 0, 1439) ||
    !within(value.duration, 30, 600) ||
    !within(value.clouds, 0, 100)
  )
    throw Error("Invalid sky");
  return value;
}
export function bindSky(form: HTMLFormElement, signal: AbortSignal) {
  const field = (id: string) => form.querySelector<HTMLInputElement>("#" + id)!;
  const clock = field("clockMode"),
    auto = field("autoCycle"),
    time = field("minutes"),
    duration = field("duration"),
    clouds = field("clouds");
  let minute = 720;
  function refresh() {
    field("elevation").disabled = field("azimuth").disabled = clock.checked;
    duration.disabled = !auto.checked;
    label(time, clockLabel(minute));
    label(duration, duration.value + " s");
    label(clouds, clouds.value + "%");
  }
  function apply(values = defaults) {
    clock.checked = values.clock;
    auto.checked = values.auto && values.clock;
    minute = values.minutes;
    time.valueAsNumber = minute;
    duration.valueAsNumber = values.duration;
    clouds.valueAsNumber = values.clouds;
    refresh();
  }
  function settings() {
    return {
      clock: clock.checked,
      auto: auto.checked,
      minutes: Math.floor(minute),
      duration: duration.valueAsNumber,
      clouds: clouds.valueAsNumber,
    };
  }
  form.addEventListener(
    "input",
    (e) => {
      if (e.target === time) {
        clock.checked = true;
        minute = time.valueAsNumber;
      }
      if (e.target === auto && auto.checked) clock.checked = true;
      if (!clock.checked) auto.checked = false;
      refresh();
    },
    { signal },
  );
  for (const button of form.querySelectorAll<HTMLButtonElement>("[data-hour]"))
    button.addEventListener(
      "click",
      () => {
        time.valueAsNumber = Number(button.dataset.hour) * 60;
        time.dispatchEvent(new Event("input", { bubbles: true }));
        form.dispatchEvent(new Event("looksky", { bubbles: true }));
      },
      { signal },
    );
  function sample(dt: number) {
    if (auto.checked) {
      minute = (minute + (dt * DAY) / duration.valueAsNumber) % DAY;
      if (Math.floor(minute) !== time.valueAsNumber) {
        time.valueAsNumber = Math.floor(minute);
        label(time, clockLabel(minute));
      }
    }
    return clock.checked ? daylight(minute) : null;
  }
  apply();
  return { settings, apply, sample };
}
