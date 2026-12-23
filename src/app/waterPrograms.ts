import type { resourceScope } from "../webgl/resources";
import { shaders, bareCoast, compactWater, lagoonWater } from "../shaders";
import type { Output } from "./contracts";
// Program lifetime belongs to the context scope, not to a scene or a frame.
export function waterPrograms(
  gl: WebGL2RenderingContext,
  scope: ReturnType<typeof resourceScope>,
  mode: string,
  initialShore: number,
  initialVegetation: number,
  status: Output["status"],
  hybrid = false,
) {
  // Specialize away terrain searches for open water. Compile the alternate
  // program only if the user crosses the shoreline toggle during this session.
  const cache: Partial<
    Record<"water" | "coast" | "sand", ReturnType<typeof scope.prog>>
  > = {};
  const failed = new Set<string>();
  const completion =
    mode === "full"
      ? gl.getExtension("KHR_parallel_shader_compile")?.COMPLETION_STATUS_KHR
      : undefined;
  type Key = keyof typeof cache;
  let pending: { key: Key; job: ReturnType<typeof scope.link> } | undefined;

  function fail(key: Key, error: unknown) {
    if (gl.isContextLost()) throw error;
    console.warn("Shader unavailable: " + key, error);
    failed.add(key);
    if (key === "water") mode = "safe";
  }
  function prepare(shore: number, vegetation: number) {
    if (pending) {
      const { job, key } = pending;
      if (!gl.getProgramParameter(job.p, completion!)) return false;
      pending = undefined;
      try {
        cache[key] = job.finish();
      } catch (error) {
        job.dispose();
        fail(key, error);
      }
    }
    if (mode === "lagoon" && !cache.water) {
      try {
        cache.water = scope.prog(...lagoonWater);
      } catch (error) {
        fail("water", error);
      }
    }
    if (mode === "full") {
      for (const key of ["coast", "sand", "water"] as const) {
        if (
          (key !== "water" && shore <= 0) ||
          (key === "coast" && vegetation <= 0) ||
          failed.has(key)
        )
          continue;
        const source = key === "sand" ? bareCoast : shaders[key];
        const variant =
          hybrid && !cache[key]
            ? ([
                source[0],
                source[1].replace(
                  "#version 300 es",
                  "#version 300 es\n#define HYBRID_ROCKS",
                ),
                source[2],
              ] as const)
            : source;
        try {
          if (!cache[key] && completion !== undefined) {
            pending = { key, job: scope.link(...variant) };
            status("Preparing Full · " + variant[2] + "…", false);
            return false;
          }
          cache[key] ??= scope.prog(...variant);
          break;
        } catch (error) {
          fail(key, error);
        }
      }
    }
    if (mode === "safe") cache.water ??= scope.prog(...compactWater);
    return true;
  }
  function program(shore: number, vegetation: number) {
    if (shore > 0 && mode === "full")
      return (
        (vegetation > 0 ? cache.coast : undefined) ?? cache.sand ?? cache.water!
      );
    return cache.water!;
  }
  function resolveShore(shore: number, vegetation: number) {
    return program(shore, vegetation) === cache.water ? 0 : shore;
  }
  const supportsRocks = () => mode === "full";
  let active = "";
  function ready(shore: number, vegetation: number) {
    if (!prepare(shore, vegetation)) {
      active = "";
      return false;
    }
    if (active !== mode) {
      active = mode;
      status("Active: " + mode, supportsRocks());
    }
    return true;
  }
  // Start asynchronous work only after framebuffer allocation and uploads;
  // synchronous WebGL queries queued behind linkProgram can otherwise stall.
  if (completion === undefined) ready(initialShore, initialVegetation);
  return {
    ready,
    resolveShore,
    supportsRocks,
    program,
    hasPlants: (p: ReturnType<typeof scope.prog>) => p === cache.coast,
    isLagoon: () => mode === "lagoon",
  };
}
