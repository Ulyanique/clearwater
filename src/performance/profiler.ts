export const passes = [
  "Ocean FFT",
  "Ripples",
  "Geometry",
  "Caustics",
  "Water",
  "Glare",
  "Bloom",
  "Composite",
] as const;
type Pass = (typeof passes)[number];
interface TimerExtension {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

export function textureBytes(
  w: number,
  h: number,
  levels: number,
  bytesPerPixel: number,
) {
  let bytes = 0;
  for (let i = 0; i < levels; i++) {
    bytes += w * h * bytesPerPixel;
    w = Math.max(1, w >> 1);
    h = Math.max(1, h >> 1);
  }
  return bytes;
}

// Never block on GPU results. At most one sampled frame is in flight.
export function createProfiler(gl: WebGL2RenderingContext) {
  const timer = gl.getExtension(
    "EXT_disjoint_timer_query_webgl2",
  ) as TimerExtension | null;
  const textures = new Map<WebGLTexture, number>();
  const timings = new Map<Pass, number>();
  const pending = new Map<Pass, WebGLQuery>();
  let active = false,
    sampling = false,
    frame = 0;
  function finish() {
    if (active) {
      gl.endQuery(timer!.TIME_ELAPSED_EXT);
      active = false;
    }
  }
  function discard() {
    for (const query of pending.values()) gl.deleteQuery(query);
    pending.clear();
  }
  function begin() {
    if (!timer) return;
    sampling = false;
    if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
      discard();
      timings.clear();
      return;
    }
    for (const [name, query] of pending) {
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) continue;
      timings.set(name, gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(query);
      pending.delete(name);
    }
    // Coprime with glare's 2/3-frame update intervals.
    sampling = frame++ % 7 === 0 && pending.size === 0;
  }
  function pass(name: Pass) {
    if (!sampling) return;
    finish();
    const query = gl.createQuery();
    if (!query) return;
    pending.set(name, query);
    gl.beginQuery(timer!.TIME_ELAPSED_EXT, query);
    active = true;
  }
  function report() {
    const bytes = Array.from(textures.values()).reduce((a, b) => a + b, 0);
    const rows = [
      `${textures.size} textures · ~${(bytes / 1048576).toFixed(1)} MiB`,
    ];
    if (!timer) rows.push("GPU timing unavailable");
    else {
      rows.push("GPU · last sample");
      for (const name of passes) {
        const ms = timings.get(name);
        rows.push(
          name.padEnd(12) + (ms === undefined ? "—" : `${ms.toFixed(2)} ms`),
        );
      }
    }
    return rows.join("\n");
  }
  return {
    begin,
    pass,
    finish,
    report,
    textures,
    dispose() {
      finish();
      discard();
      textures.clear();
    },
  };
}
