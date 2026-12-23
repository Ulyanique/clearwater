import { paint } from "./range";
export function bindOptics(signal: AbortSignal, query: URLSearchParams) {
  const optics = Array.from(
    document.querySelectorAll<HTMLInputElement>("#optics input"),
  );
  const uniforms = optics.map((input) => {
    const override = query.get(input.id.toLowerCase());
    if (override && Number.isFinite(Number(override))) input.value = override;
    paint(input);
    const uniform = { name: "u" + input.id, value: input.valueAsNumber / 100 };
    input.addEventListener(
      "input",
      () => {
        uniform.value = input.valueAsNumber / 100;
        paint(input);
      },
      { signal },
    );
    return uniform;
  });
  for (const [id, values] of Object.entries({
    crystal: {
      Mirror: 65,
      Spark: 125,
      Detail: 65,
      Shelf: 55,
      Scatter: 85,
      Grain: 120,
    },
    deepBlue: {
      Mirror: 150,
      Spark: 80,
      Detail: 140,
      Shelf: 170,
      Scatter: 140,
      Grain: 80,
    },
    resetOptics: {},
  })) {
    document.getElementById(id)!.addEventListener(
      "click",
      () => {
        const settings: Partial<Record<string, number>> = values;
        optics.forEach((input, i) => {
          input.value = String(settings[input.id] ?? input.defaultValue);
          uniforms[i].value = input.valueAsNumber / 100;
          paint(input);
        });
      },
      { signal },
    );
  }
  return uniforms;
}
