import type { bindPanel } from "./scenePanel";

// Scene v1 remains readable. The envelope also captures session-only controls.
export function configuration(
  controls: ReturnType<typeof bindPanel>,
  signal: AbortSignal,
) {
  const { panel } = controls;
  const fields = Array.from(
    panel.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
      "#display select,#display input:not([type=file]),#camera input,#camera select,#sound input:not(#audio-enabled)",
    ),
  );
  const editor = panel.querySelector<HTMLTextAreaElement>("#jsonText")!;
  const notice = panel.querySelector("#notice")!;
  const checked = (el: HTMLInputElement | HTMLSelectElement) =>
    el instanceof HTMLInputElement && el.type === "checkbox";
  function serialize() {
    const pose = { x: 0, z: 0, yaw: 0, pitch: 0 };
    panel.dispatchEvent(new CustomEvent("readpose", { detail: pose }));
    return JSON.stringify(
      {
        version: 2,
        scene: JSON.parse(controls.serialize()),
        pose,
        settings: Object.fromEntries(
          fields.map((el) => [
            el.id,
            checked(el)
              ? (el as HTMLInputElement).checked
              : el instanceof HTMLInputElement
                ? el.valueAsNumber
                : el.value,
          ]),
        ),
      },
      null,
      2,
    );
  }
  function restore(text: string) {
    if (text.length > 8192) throw Error();
    const data = JSON.parse(text);
    if (data.version === undefined) {
      controls.restore(text);
      return "Scene imported";
    }
    if (data.version !== 2) throw Error();
    const { pose, settings } = data;
    if (
      ![pose.x, pose.z, pose.yaw, pose.pitch].every(
        (n) => Number.isFinite(n) && Math.abs(n) <= 1e6,
      ) ||
      Math.abs(pose.pitch) > Math.PI / 2
    )
      throw Error();
    for (const el of fields) {
      const value = settings[el.id];
      if (
        checked(el)
          ? typeof value !== "boolean"
          : el instanceof HTMLSelectElement
            ? !Array.from(el.options).some((o) => o.value === value)
            : !Number.isInteger(value) ||
              value < Number(el.min) ||
              value > Number(el.max)
      )
        throw Error();
    }
    controls.restore(JSON.stringify(data.scene));
    // Altitude cancels automatic motion, so restore motion last.
    for (const el of [
      ...fields.filter((el) => el.id !== "motion"),
      panel.querySelector<HTMLSelectElement>("#motion")!,
    ]) {
      if (checked(el)) (el as HTMLInputElement).checked = settings[el.id];
      else el.value = String(settings[el.id]);
      el.dispatchEvent(new Event("input"));
      el.dispatchEvent(new Event("change"));
    }
    panel.dispatchEvent(new CustomEvent("writepose", { detail: pose }));
    return "Loaded · Apply display settings to switch graphics";
  }
  editor.addEventListener("keydown", (e) => e.stopPropagation(), { signal });

  panel.querySelector("#copyJson")!.addEventListener(
    "click",
    async () => {
      editor.hidden = false;
      editor.value = serialize();
      editor.select();
      try {
        await navigator.clipboard.writeText(editor.value);
        notice.textContent = "Settings copied";
      } catch {
        notice.textContent = "Select text and copy manually";
      }
    },
    { signal },
  );
  panel.querySelector("#pasteJson")!.addEventListener(
    "click",
    () => {
      if (editor.hidden) {
        editor.hidden = false;
        editor.focus();
        return;
      }
      try {
        notice.textContent = restore(editor.value);
      } catch {
        notice.textContent = "Invalid configuration";
      }
    },
    { signal },
  );
  return { serialize, restore };
}
