// Fixed profiles select a fraction of the device-pixel viewport (DPR capped at 2).
const presets = new Map([
  ["low", 0.5],
  ["medium", 0.72],
  ["high", 0.9],
  ["ultra", 1],
]);
export function qualityPlan(
  query: URLSearchParams,
  fixed: boolean,
  dpr: number,
) {
  const name = query.get("quality") ?? "auto";
  const custom = name === "custom" ? Number(query.get("scale")) : NaN;
  const scale = custom >= 0.42 && custom <= 1 ? custom : presets.get(name);
  return {
    scale: scale ?? (fixed ? 1 : dpr > 1.5 ? 0.72 : 0.95),
    adaptive: !fixed && scale === undefined,
    glare: name !== "low" && !query.has("noglare"),
  };
}
