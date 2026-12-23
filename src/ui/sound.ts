import {
  channels,
  soundscape,
  type Mix,
  type SoundFrame,
} from "../audio/soundscape";
import { paint } from "./range";
export function bindSound(panel: HTMLElement, signal: AbortSignal) {
  const field = (key: string) =>
    panel.querySelector<HTMLInputElement>("#audio-" + key)!;
  const toggle = field("enabled");
  const status = panel.querySelector<HTMLElement>("#audio-status")!;
  let context: AudioContext | undefined,
    engine: ReturnType<typeof soundscape> | undefined;
  function mix() {
    const values = {} as Mix;
    for (const key of channels) {
      const slider = field(key);
      paint(slider);
      values[key] = slider.valueAsNumber / 100;
    }
    engine?.mix(values);
  }
  function dispose() {
    engine = undefined;
    toggle.checked = false;
    void context?.close();
    context = undefined;
  }
  async function sync() {
    const active = context;
    if (!active) return;
    try {
      if (document.hidden) await active.suspend();
      else await active.resume();
    } catch {
      if (active === context) fail();
    }
  }
  function fail() {
    dispose();
    status.textContent = "Audio unavailable. Check browser permissions.";
  }
  toggle.addEventListener(
    "change",
    () => {
      status.textContent = "";
      if (!toggle.checked) {
        dispose();
        return;
      }
      try {
        context = new AudioContext();
        engine = soundscape(context);
        mix();
        void sync();
      } catch {
        fail();
      }
    },
    { signal },
  );
  document.addEventListener("visibilitychange", sync, { signal });
  for (const key of channels)
    field(key).addEventListener("input", mix, { signal });
  mix();
  return {
    dispose,
    frame(frame: SoundFrame) {
      engine?.frame(frame);
    },
  };
}
