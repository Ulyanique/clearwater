/** @param {URLSearchParams} query */
export function readOptions(query) {
  /** @param {string} key */
  function numeric(key) {
    const raw = query.get(key)?.trim();
    return raw && Number.isFinite(Number(raw)) ? Number(raw) : null;
  }
  const frames = numeric("frames") ?? 4;
  return {
    time: numeric("t"),
    frames: Number.isSafeInteger(frames) && frames > 0 ? frames : 4,
    yaw: numeric("yaw") ?? 0,
    pitch: numeric("pitch") ?? -0.72,
  };
}
