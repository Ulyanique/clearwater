// Count application ownership, not driver residency. Weak keys never keep GL
// handles alive. Only the diagnostic device uses the instrumented context.
const pairs = [
  ["createTexture", "deleteTexture", "textures"],
  ["createFramebuffer", "deleteFramebuffer", "framebuffers"],
  ["createBuffer", "deleteBuffer", "buffers"],
  ["createVertexArray", "deleteVertexArray", "vertexArrays"],
  ["createProgram", "deleteProgram", "programs"],
  ["createShader", "deleteShader", "shaders"],
  ["createQuery", "deleteQuery", "queries"],
  ["fenceSync", "deleteSync", "syncs"],
] as const;
export function trackResources(context: WebGL2RenderingContext) {
  const methods = new Map<PropertyKey, unknown>();
  const counts: Record<
    string,
    { created: number; deleted: number; live: number; peak: number }
  > = {};
  let textureBytes = 0,
    peakTextureBytes = 0;
  const sizes = new WeakMap<object, number>();
  for (const [create, remove, name] of pairs) {
    const live = new WeakSet<object>();
    const count = { created: 0, deleted: 0, live: 0, peak: 0 };
    counts[name] = count;
    methods.set(create, (...args: unknown[]) => {
      const handle = Reflect.apply(context[create], context, args);
      if (handle) {
        live.add(handle);
        count.created++;
        count.live++;
        count.peak = Math.max(count.peak, count.live);
      }
      return handle;
    });
    methods.set(remove, (handle: object | null) => {
      Reflect.apply(context[remove], context, [handle]);
      if (handle && live.delete(handle)) {
        count.deleted++;
        count.live--;
        if (name === "textures") textureBytes -= sizes.get(handle) ?? 0;
      }
    });
  }
  // Native WebGL methods require the real context as receiver.
  const gl = new Proxy(context, {
    get(target, key) {
      if (methods.has(key)) return methods.get(key);
      const value = Reflect.get(target, key, target);
      if (typeof value !== "function") return value;
      const bound = value.bind(target);
      methods.set(key, bound);
      return bound;
    },
  });
  return {
    gl,
    storage(t: WebGLTexture, bytes: number) {
      sizes.set(t, bytes);
      textureBytes += bytes;
      peakTextureBytes = Math.max(textureBytes, peakTextureBytes);
    },
    snapshot() {
      return {
        textureBytes,
        peakTextureBytes,
        objects: Object.fromEntries(
          Object.entries(counts).map(([k, v]) => [k, { ...v }]),
        ),
      };
    },
  };
}
export type ResourceReport = ReturnType<
  ReturnType<typeof trackResources>["snapshot"]
>;
